# ADR 0012 — Kartenkacheln selbst gehostet

## Kontext

Die Basemap kam von `api.protomaps.com`: ein Protomaps-Key in
`NEXT_PUBLIC_PROTOMAPS_API_KEY`, im Stil an jede Kachel-URL gehängt, und
`api.protomaps.com` als Pflichteintrag in der CSP. Das funktionierte, hat aber
drei Kosten: ein Key, der gepflegt werden muss; eine Fremddomain, die über die
Erreichbarkeit der Karte entscheidet; und ein Anbieter, dessen Tarif sich
ändern kann, ohne dass wir etwas daran ändern.

Ein Testaufbau mit einem lokalen Kachelserver zeigte: der Protomaps-Basemap
lässt sich als **PMTiles**-Archiv für den eigenen Ausschnitt ausliefern. Das
Archiv braucht keinen Server, nur HTTP-Range-Requests — MapLibre holt sich
Verzeichnis und Kachel selbst.

Gemessen am Protomaps-Basemap vom 22.12.2026 (planetiler, Schema v4.15.2):

| Ausschnitt | Zoom | Größe |
|---|---|---|
| Südtirol zu eng (10.4–12.5 / **46.4**–47.1) | 0–14 | 63 MB |
| Südtirol (10.3–12.5 / 46.2–47.1) | 0–14 | 76 MB |
| Trento–Bozen–Brenner–Innsbruck (10.3–12.5 / 45.95–47.4) | 0–14 | 136 MB |
| bis Verona (10.3–12.5 / 45.3–47.4) | 0–14 | 227 MB |
| Alpen gröber (9.0–12.6 / 45.3–48.3) | 0–**13** | 296 MB |
| **Alpen (9.0–12.6 / 45.3–48.3), ungeschnitten** | 0–14 | **570 MB** |

Die erste Zeile ist der Fehler, der am 29.12. live ging: `46.4` als Südgrenze
schneidet das Unterland ab. Neumarkt (46.31), Salurn (46.24) und alles südlich
von Bozen hatten keinen Untergrund — die Karte war dort leer, während Bozen
selbst ging. Aufgefallen ist es dem Nutzer, nicht dem Build: Prüfsumme und
Größe waren ja richtig.

Danach kam Trento/Innsbruck dazu (136 MB) — und die nächste Kante war wieder
dort, wo Züge hinfahren: Verona und München. Deshalb steht am Ende der
ungeschnittene Alpenausschnitt. Er ist der einzige, bei dem die Frage „liegt
das Ziel noch drin?" nicht mehr auftaucht.

## Entscheidung

1. **Ein Archiv, ungeschnitten.** `scripts/build-tiles.sh` übernimmt das
   vollständige Protomaps-Alpenarchiv (bbox 9.0,45.3 – 12.6,48.3, Zoom 0–14,
   570 MB). Zoom 14 ist die Stufe, bis zu der die Vorlage zeichnet; der
   Routenflug endet bei 13, der Haltestellen-Fokus liegt bei 16 und wird von
   MapLibre aus z14 hochskaliert.

   Drei Zuschnitte sind vorhergesagt worden: Südtirol (Neumarkt fehlte),
   plus Trento/Innsbruck, und jeder endete an einer Kante, an der Züge
   fahren — Verona, München. Der Ausschnitt folgt damit der Auskunft, nicht
   der Provinzgrenze.

   Größe ist kein Laufzeit-Argument: das Archiv ist ein Build-Artefakt, der
   Browser holt per Range-Request nur die sichtbaren Kacheln. Ein Nutzer in
   Bozen lädt dieselben paar Hundert KB wie bei einem 136-MB-Archiv; die
   570 MB kosten GitHub-Upload, Build-Download und Platz im Deployment.
2. **Ausgeliefert wird same-origin.** Die Datei liegt unter
   `public/tiles/alps.pmtiles`; der Stil zeigt auf `pmtiles://<origin>/tiles/…`.
   Damit fällt `api.protomaps.com` aus der CSP, und der Key entfällt
   vollständig (Code, `.env.example`, Vorschau: `apiKey()`, `withKey()`,
   `VITE_PROTOMAPS_API_KEY`).
3. **Nicht im Repo, sondern im Release.** 570 MB als Git-Objekt wachsen bei
   jedem neuen OSM-Stand um die volle Größe in der History (Kacheln sind gzip,
   Delta-Kompression bringt fast nichts). Das Archiv hängt deshalb als
   Release-Asset am Tag `tiles-<OSM-Stand>`; `scripts/fetch-tiles.mjs` holt es
   beim Build (`predev`, `prebuild`, `prebuild:ci`, `pretest:e2e`,
   `prepreview:map`) und prüft **Größe, SHA256, Ausschnitt und Zoomstufe**. Ein
   abgebrochener Download bricht den Build ab, statt eine leere Karte
   auszuliefern. Die Ausschnittsprüfung liest den PMTiles-Kopf und vergleicht
   ihn mit den Grenzpunkten aus `build-tiles.sh` — sie hätte den Fehler vom
   29.12. beim ersten Build gefangen.
4. **Vercel trägt das.** Nachgemessen am eigenen Deployment:
   `Range: bytes=0-99` → `206` mit `accept-ranges: bytes` und
   `content-range`. `.pmtiles` ist `application/octet-stream` und steht nicht
   auf Vercels Kompressions-Allowlist — es kommt also kein `Content-Encoding`
   dazwischen, das die Byte-Offsets verschieben würde (genau daran scheitert
   PMTiles auf GitHub Pages). `/tiles/*` bekommt `immutable`, weil der Inhalt
   pro Deployment fest ist.
5. **Attribution bleibt.** Die Daten sind OSM (ODbL), die Zeile
   „Protomaps © OpenStreetMap“ steht unverändert im Stil — jetzt als Konstante
   statt aus den Archiv-Metadaten (`metadata: false` spart eine Anfrage pro
   Karte).

## Folgen

- **Kachelstand ist ein Release.** Ein Refresh heißt: neues Alpenarchiv holen,
  `scripts/build-tiles.sh` laufen lassen, Release (Release und Asset in
  **einem** `gh release create` — sonst cached GitHubs CDN die 404 des noch
  leeren Pfads und der Download bleibt kaputt, am 29.12. zweimal passiert),
  Prüfsumme, Größe, URL und Erwartung in `scripts/fetch-tiles.mjs` eintragen.
  Das Archiv selbst altert still — es gibt keinen Hinweis in der App, wenn der
  Stand Monate alt ist. Rhythmus: bei Bedarf, mindestens einmal im Quartal.
- **Der Build braucht Netz.** Ohne Release-Asset kein Build; offline nur mit
  bereits vorhandener `public/tiles/alps.pmtiles` (`fetch:tiles` überspringt
  sie, wenn die Prüfsumme passt).
- **Zoom 15+ ist Overzoom.** Straßen und Gebäude werden im Haltestellen-Fokus
  gröber, Beschriftungen bleiben scharf. Braucht es später mehr Detail, wäre
  ein z15-Nachschnitt für Bozen/Meran/Brixen der Weg (`pmtiles merge`); der
  verlangt disjunkte Gebiete und ist nicht erprobt.
- **Der Ausschnitt ist weiterhin eine Grenze, nur weiter draußen.** Mailand,
  München, Verona und Brescia sind drin; Bologna, Venedig und Zürich (8.54 liegt
  westlich von 9.0) nicht. Wer ihn ändert, zieht drei Stellen mit: die
  Erwartung in `scripts/build-tiles.sh`, `ERWARTET` und `ORTE` in
  `scripts/fetch-tiles.mjs` (dort bricht der Build, wenn etwas fehlt) und die
  Tabelle oben.
- **570 MB pro Arbeitskopie.** `public/tiles/alps.pmtiles` liegt gitignored im
  Baum; auf dem Host ist die Platte knapp (29.12.: 45 GB, 97 % voll). Wer den
  Baum mehrfach klont oder Worktrees anlegt, rechnet mit 570 MB je Kopie.
  Platz sparen ohne Verlust: die Datei löschen — `npm run fetch:tiles` holt sie
  beim nächsten `dev`, `build` oder `test:e2e` in wenigen Sekunden zurück
  (Prüfsumme und Ausschnitt werden dabei geprüft).
- **Kein Zweitanbieter als Rückfall.** Fällt das Release-Asset weg, bricht der
  Build — sichtbar, aber ohne Karte. Ein stiller Rückfall auf
  `api.protomaps.com` wäre die schlechtere Wahl: er würde den Ausfall
  verstecken und den Key wieder einführen.
- **Satellit bleibt fremd.** `server.arcgisonline.com` liefert weiter die
  Luftbilder; PMTiles hat keine Rasterdaten.
