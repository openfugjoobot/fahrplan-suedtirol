# ADR 0011 — Nutzungsstatistik: anonym, aggregiert, ohne Rohdaten

## Kontext

Die App soll zeigen, wie sie benutzt wird: wie viele Anfragen ankommen, wie
oft der Abfahrtsmonitor und die Verbindungssuche laufen, welche Haltestellen
gefragt sind und wie viele Fahrtbegleiter
gestartet und beendet werden. Bisher gab es dafür nichts — nur den
TTL-Cache, der nach 30 Sekunden nichts mehr über Nutzung sagt.

Die Live-App läuft auf Vercel, hinter einem CDN (`cachedJson` mit
`s-maxage`). Es gibt keine gemeinsame Platte zwischen den Funktionsinstanzen.
Die App hat keine Konten (ADR 0003) und verspricht, dass Position und Fahrt
im Gerät bleiben (ADR 0007). Eine Statistik darf dieses Versprechen nicht
unterminieren.

## Entscheidung

1. **Nur Tagesaggregate, keine Rohdaten.** Gespeichert wird ein Zähler je Tag:
   `art|schlüssel → Anzahl` plus ein Wochentag×Stunde-Raster. Es gibt keine
   Zeile pro Anfrage, keinen Zeitstempel und keinen Freitext. Ein Tag ist ein
   JSON-Dokument in Upstash Redis, geschrieben über ein Lua-Skript (atomar,
   ein Aufruf).
2. **Kein Suchtext, keine Filter.** Die Haltestellensuche zählt nur die
   Anfrage. Der eingegebene Text kann Adressen oder Namen enthalten und bleibt
   im Gerät. Suchoptionen (Umstiege, Gehtempo, Barrieren, Verkehrsmittel)
   werden nicht erfasst: Sie sagen wenig über die Nutzung und kosten nur
   Daten. Statt ihrer zeigt das Dashboard den Weg von der Suche über den
   gestarteten Begleiter bis zur Ankunft.
   „Häufigste Haltestellen“ ergibt sich aus den von der App aufgelösten
   EFA-IDs samt Namen aus der Antwort — das ist genauer als der Tipptext.
3. **Besucher ohne Personenbezug.** Ein Besuch ist ein HMAC aus
   `x-forwarded-for` und User-Agent mit einem Salz, das nur für den Tag gilt
   und nach 48 Stunden aus Redis verschwindet. Der Digest wird nicht
   gespeichert, sondern nur in einen HyperLogLog gegeben. Danach ist weder
   der Besucher noch die Zuordnung rekonstruierbar. `DNT: 1` und
   `Sec-GPC: 1` schalten die Zählung ab.
4. **Schreiben kostet fast nichts.** Jede Instanz puffert im Speicher und
   schreibt gebündelt (`STATS_FLUSH_MS`, `STATS_FLUSH_EVENTS`), angestoßen über
   Nexts `after()` — also nach der Antwort. Ein Redis-Kommando je Anfrage wäre
   mit den Abfragen der App und der Upstash-Quote nicht vertretbar. Der Puffer
   ist best effort: ein verlorenes Fenster ist verkraftbar, eine scheiternde
   Anfrage nicht.
5. **Jede Route wird umschlossen.** `withStats("name", handler)` zählt Status
   und Anfrage; die Detailzähler setzen die Handler über `track.ts`. Ein
   Wächter-Test prüft, dass jede Datei unter `src/app/api/**/route.ts`
   `withStats` benutzt, damit eine neue Route nicht still durchfällt.
   `/api/health` bleibt ausgenommen, sonst dominieren Healthchecks.
   `/api/vehicles` läuft durch die Umhüllung, wird aber **nicht gezählt**: Der
   Fahrzeug-Poller läuft im Hintergrund, sagt nichts über Nutzung und würde
   die Zahlen dominieren. Der Bericht ignoriert auch alte Zähler.
6. **Das Dashboard ist offen, aber versteckt.** `/analytics` liegt außerhalb
   der Sprachpfade (Ausnahme im Middleware-Matcher), ist nirgends verlinkt,
   trägt `noindex, nofollow` im Kopf und in `robots.txt` und wird nicht
   gecacht. Bewusst kein Passwort: es gibt kein Konto, die Zahlen sind
   aggregiert und ohne Personenbezug. Wer die Adresse kennt, sieht
   Betriebszahlen — das ist die bewusst akzeptierte Folge.
7. **Daten aus den bestehenden Stores sind kein Tracking.** „Begleiter gerade
   aktiv“, „Push-Abos“ und „Geräte“ liest das Dashboard direkt aus den
   vorhandenen Stores. Diese Zahlen entstehen ohnehin, sie werden nicht
   zusätzlich erhoben.
8. **Die Landing Page zählt getrennt.** Sie nutzt dieselben API-Routen wie die
   Auskunft; ihre Aufrufe tragen `source=landing` (Demo-Linie, Ring, Ticker).
   Haltestellen und Start/Ziel-Paare bekommen dann das Präfix `landing:` und
   stehen im Dashboard in einer eigenen Karte. Die App-Rangliste bleibt frei
   davon; in den Gesamtzahlen sind die Aufrufe enthalten, weil es echte
   Anfragen sind. Ohne den Parameter gilt eine Anfrage als App-Nutzung — ein
   Aufrufer kann sich also selbst „verstecken“, was für eine Nutzungsstatistik
   ohne Konten unerheblich ist.

## Folgen

- **Die Zahlen sind Untergrenzen.** Antworten mit `s-maxage` beantwortet der
  CDN-Cache, ohne die Funktion aufzurufen. Das steht als Hinweis auf der Seite.
  Wer die echte Last braucht, fragt die Vercel-Logs, nicht dieses Dashboard.
- **Aufbewahrung 90 Tage** (`STATS_RETENTION_DAYS`). Tagesdokumente, Namen und
  Besucher-Skizzen laufen danach aus; das Dashboard zeigt höchstens 90 Tage.
- **Ohne Upstash Redis** (Dev, Docker ohne Redis) arbeitet ein flüchtiger
  Speicher-Store. Das Dashboard sagt das. Auf Vercel ist Redis der Regelfall.
- **Neue Routen brauchen einen Eintrag** in `ROUTE_LABELS` und die
  `withStats`-Umhüllung; der Wächter-Test erzwingt beides.
- **Neue Ereignisarten** gehören in `track.ts` — nicht als freier String in
  einen Handler.
- Der Store ist kein Ersatz für Monitoring: Fehlerraten je Statuscode sind
  grob (nur 4xx/5xx), Latenzen werden nicht erfasst.

## Nachtrag — welche Adresse zählt (Audit 2026-12)

`clientAddress` nahm den **ersten** Eintrag aus `x-forwarded-for`. Diese Liste
wächst nach hinten: Nginx hängt mit `$proxy_add_x_forwarded_for` die Adresse
an, die es gesehen hat — der erste Eintrag ist der, den der Client selbst
behauptet. Wer bei jeder Anfrage eine andere Adresse mitschickte, zählte damit
als viele Besucher. Für den Datenschutz harmlos (der Digest bleibt pseudonym
und das Salz tagesgebunden), für die Zahl nicht.

Jetzt gilt `x-real-ip` zuerst (setzt der Proxy auf die echte
Verbindungsadresse), sonst der **letzte** Eintrag der Weiterleitungsliste.
Grenze: hinter zwei Proxies ist der letzte Eintrag die Adresse des CDN und
alle Menschen fallen zusammen. Das ist eine Untergrenze wie die übrigen
Zahlen hier.

