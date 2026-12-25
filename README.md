# fahrplan·südtirol

Fahrplan-Frontend für Südtirols öffentliche Verkehrsmittel: Verbindungen,
Abfahrten und aktuelle Meldungen aus dem EFA-Server der STA.

Nachfolger des Prototyps `sta-mbk-app` (siehe `docs/adr/0005`): klare Schichtung,
typisiertes Echtzeitmodell, deutsche Ortsnamen aus EFA (siehe `docs/adr/0006`).

## Schnellstart

```bash
npm ci
npm run dev          # http://localhost:3000
npm test             # Unit- und Komponententests (Vitest)
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run test:e2e     # Playwright, Desktop + Mobile (inkl. axe-Audit)
npm run build && npm start
```

## Betrieb

**Produktiv: Vercel** (Region `fra1`, Projekt `fahrplan-suedtirol`,
Domain `https://fahrplan-suedtirol.vercel.app`).

`fahrplan.fugjoo.com` leitet dorthin um und wird abgeschaltet — wer Links
baut oder in Doku schreibt, nimmt die `vercel.app`-Adresse.

```bash
vercel deploy --prod --yes    # Build und Deploy in der Cloud
```

Auf Vercel gibt es keine gemeinsame Platte, deshalb cached dort **das CDN**
statt SQLite: jede Lese-Route schickt `Cache-Control: public,
s-maxage=<TTL>, stale-while-revalidate=<TTL>` (`cachedJson` in `src/lib/http.ts`).
Der Prozess-Cache (`TtlCache`) läuft auf Vercel im Speicher, pro Instanz.

**Zusätzlich: Docker auf dem Server** (Container `fahrplan-suedtirol-app`,
Port **3210**, intern 3000) — lokaler Betrieb und Rückfallebene.

```bash
docker compose build
docker compose up -d --no-build
```

Health: `GET /api/health` (prüft auch die EFA-Erreichbarkeit).

Fahrzeuge: `GET /api/vehicles` liefert alle laufenden Fahrzeuge aus dem
SIRI-VM-Feed der STA (`https://efa.sta.bz.it/siri-lite/vehicle-monitoring`,
gzip ~31 kB je Abruf). Der Client fragt alle 5 s, solange die Anzeige im
Einstellungsmenü eingeschaltet ist; im Hintergrund-Tab pausiert er. Der
Stop-Ref aus dem Feed geht **unverändert** weiter — keine Ableitung aus
`it:22021…`-Teilen.

- `EFA_BASE_URL` — EFA-Basis (Default `https://efa.sta.bz.it/app`)
- `CACHE_DB_PATH` — SQLite-Datei des TTL-Caches (Volume `cache-data`)
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — Web-Push-Schlüssel
  (ohne sie meldet `/api/push` keinen öffentlichen Schlüssel und die App bietet
  keine Push-Meldungen an)
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (bzw. die
  Vercel-Namen `KV_REST_API_URL` / `KV_REST_API_TOKEN` aus der
  Upstash-Redis-Integration) — gemeinsamer Store für Push-Abos,
  Meldungsstand und Fahrtbegleiter (ohne Redis lokal `data/push-store.json`
  und `data/companion-store.json`; Pfad über `COMPANION_STORE_PATH`)
- `CRON_SECRET` — Bearer-Secret für `POST /api/push/dispatch` und
  `POST /api/companion/dispatch`; derselbe Wert liegt in GitHub als
  Repository-Secret für `.github/workflows/push.yml` (alle 10 Minuten, weil
  Vercel Hobby nur tägliche Cron-Jobs erlaubt). Für den Minutentakt des
  Fahrtbegleiters ruft ein Host-Cron `scripts/companion-watch.sh` auf.
- `COMPANION_CRON_SECRET` — eigenes Bearer-Secret **nur** für den
  Host-Minutentakt (in Vercel als Secret, lokal in
  `~/.config/fahrplan-companion.env`, `chmod 600`). `/api/companion/dispatch`
  akzeptiert es neben `CRON_SECRET`; so muss der gemeinsame Schlüssel nicht
  auf den Host.

## Architektur

```
src/efa/          EFA-Wire-Format: client, endpoints, mappers, Fixtures
src/domain/       reine Typen und Regeln (kein EFA, kein React)
src/server/       Use-Cases + SQLite-TTL-Cache
src/app/api/      dünne Route Handler (Zod → Use-Case → JSON)
src/hooks/        Such-/Abfahrts-Zustand, Datenabruf (React Query)
src/lib/          kleine Helfer ohne UI (Datum, Label, Text)
src/components/   UI nach Domäne (search, results, detail, departures, messages, map, shell, ui)
```

**Abhängigkeitsrichtung:** `domain` kennt niemanden, `efa` mappt hinein,
`components` konsumiert nur Domain-Typen. Wire-Formate verlassen `efa/` nie.

## Seiten

Die App ist unter `/<locale>` erreichbar: `/de`, `/it`, `/en`. Middleware setzt
die Sprache nach Browsersprache und Cookie, Rückfall ist Englisch.

- **Fahrplanauskunft** — die eigentliche App (`/<locale>`)
- **Landing Page** — `/<locale>/landing`, gesetzt wie ein Fahrplanblatt: der
  Hero mit der alten Route-Illustration (Berge, Fahrzeuge, laufender Punkt),
  sieben nummerierte Abschnitte (In der Nähe, Ring, Fahrtbegleiter, Funktionen,
  Ansichten, Installieren, Fragen) und Fußzeile. Der Ring ist die Bühne der
  Auskunft selbst (`RingStage`) auf der vollen Karte; Ziehen oder zwei Tipps
  suchen eine Verbindung über dieselbe API und zeichnen den Verlauf auf der
  Karte — ohne Ergebnisliste. „In der Nähe" steht als eigene Sektion mit
  `NearbyDepartures`. Die Ansichten laufen als Karussell aus zehn echten
  Aufnahmen (kein Autoplay). Eigene CSS-Klassen (`fp-landing*`, `fp-section*`,
  `fp-instrument*`, `fp-carousel*`, `fp-strip*`), weil hier nicht die
  App-Oberfläche steht.
- **404** — `/<locale>/not-found`, dreisprachig, mit dem Schild-Icon aus den
  Meldungen als Anker.

**Theme:** gespeichert unter `fahrplan-theme` (`system`/`light`/`dark`). Ein
Inline-Skript im `<head>` setzt es vor dem ersten Zeichnen; nach clientseitiger
Navigation setzt ein kleiner Wächter in `providers.tsx` die Wahl erneut, weil
React dabei das `<html>`-Element neu rendert.

**PWA:** installierbar. Das Manifest entsteht je Sprache in
`src/app/[locale]/manifest.webmanifest/route.ts` (keine `public/manifest.json`),
der Worker liegt in `public/sw.js`. Ein schmaler Streifen unter der Kopfzeile
erklärt die Installation; er ist nach dem Wegtippen eine Woche still
(`fahrplan:install-bar`).

**Push-Meldungen:** Beim Start wird zusammen mit der Standortabfrage auch die
Push-Berechtigung angefragt; wer zustimmt, bekommt automatisch ein Abo. In den
Einstellungen unter „Push-Meldungen“ lässt sich das jederzeit ausschalten
(`fahrplan:push-disabled`). Der Service Worker zeigt neue wichtige
Verkehrsmeldungen (`high`/`veryHigh`) auch bei geschlossener App an; ein Tipp
öffnet das Meldungs-Sheet (`?messages=1`). Zustellung und Stand liegen in
Upstash Redis, verschickt wird per `web-push` mit VAPID-Schlüsseln.

**Fahrtbegleiter:** In den Verbindungsdetails startet das Symbol neben
„Teilen“ eine Begleitung für die ganze Fahrt (auch mit Umstiegen). Der Browser
verfolgt die aktive Etappe über `/api/trip-run`, erkennt Ein- und Ausstieg über
die Haltestellen-Geofence (`watchPosition`, nur bei sichtbarer Seite) und
meldet Vorlauf, Ausstieg, Umstieg, Anschlussrisiko, Verspätung, Steigwechsel,
Ausfall und Ankunft. Der Zustand liegt in `fahrplan:companion`; die Position
bleibt im Gerät und wird nie übertragen.

Die Kopfzeile zeigt einen Eintrag „Fahrtbegleiter“ **nur, solange eine Fahrt
läuft** (mit Punkt); ohne aktive Fahrt ist er ausgeblendet. Er öffnet die
kompakte Vollansicht: oben die Reiseübersicht
und die dominante Karte „Nächster Schritt“ mit großer Zeit, Countdown und
„Auf der Karte zeigen“, darunter **nur die gewählte Etappe** als dieselbe
Perlenkette wie in den Verbindungsdetails (Achse, Start-/Zielknoten,
Zwischenhalte, Zielhaltestelle und darunter die Umstiegszeit); der aktive
Bus/Zug liegt als Marke auf der Kette zwischen letztem und nächstem Halt. Die
Etappenwahl mit Vor/Zurück und Linien-Chips sitzt fest am unteren Rand; die
Karte öffnet sich über „Karte“ neben Halt und Haltestellenzahl. Beim
Öffnen ist die aktive Etappe gewählt. **Fußwege sind eigene Etappen** und
werden vor dem Start angekündigt; dazu „Bin eingestiegen“/„Bin ausgestiegen“
als Korrektur. Die Karte zeichnet den **gesamten** Verlauf
aller Etappen; ein Etappenwechsel in der Ansicht zoomt auf genau diese Etappe,
„Auf der Karte zeigen“ auf den aktuellen Halt. Tipp- und Kartenkarte entfallen
bewusst: die Karte ist bereits neben bzw. hinter der Ansicht, und der nächste
Schritt steht schon in der großen Karte.

Auf dem Desktop tritt die Ansicht an die Stelle der Suchspalte (die Karte
bleibt sichtbar); mobil öffnet sie als **Bottom-Sheet** (`DragSheet`) mit Griff
und den Stufen peek/full, wie die anderen Sheets der App.

Für Meldungen bei geschlossenem Browser meldet der Client die Fahrt am
Push-Abo an (`POST /api/companion`). Der Server wertet sie im Minutentakt aus
(`POST /api/companion/dispatch`, Bearer `CRON_SECRET`) — ohne Ortung: er nimmt
den Einstieg nach der Abfahrt an und meldet den Ausstieg aus der
EFA-Prognose. Ein Eintrag liegt nur am Abo, nicht an einer Person, und wird
nach dem Ziel (15 Minuten Karenz) bzw. spätestens nach 24 Stunden gelöscht
(ADR 0007, Nachtrag zu ADR 0003).

**Fahrtenbuch:** Jede am Ziel angekommene Fahrt des Fahrtbegleiters landet
einmalig (je `plan.id`) lokal unter `fahrplan:journey` — mit Start und Ziel
aus EFA, Linien, Datum (Europe/Rome) und Verkehrsmitteln. Daraus entstehen
Bilanz und Abzeichen (Erste Fahrt, Fünf/Zehn Fahrten, Umstieg, Zug/Bus/Seilbahn,
Fünf Linien, Drei Tage in Folge). Bei Ankunft bestätigt eine kleine Karte in der
Vollansicht den Eintrag und nennt neue Abzeichen; das vollständige Fahrtenbuch
öffnet sich über das Einstellungsmenü. **GPS-first:** Liegt eine Position und
sind die Zielkoordinaten bekannt, zählt nur eine per Geofence/Nähe bestätigte
Ankunft; ohne GPS-Fix bleiben Zeitankunft und „Bin ausgestiegen“ als Fallback.
Alles bleibt auf dem Gerät, ohne Konto und ohne Server.

Minutentakt auf dem Host (Secret aus der Vercel-Umgebung, nicht ins Repo):

```cron
* * * * * { date -Is; . /home/ubuntu/.config/fahrplan-companion.env && /home/ubuntu/projects/fahrplan-suedtirol/scripts/companion-watch.sh; } >> /tmp/fahrplan-companion.log 2>&1
```

## Screenshots der Landing Page

Die Bilder werden nicht von Hand gepflegt, sondern erzeugt. Es gibt sie je
Sprache (`de`, `it`, `en`) und je Farbschema (`light`, `dark`) — der Slider
zeigt die Sprache des Abschnitts und folgt dem gespeicherten Theme.

```bash
npm run dev                                                        # Dev-Server auf Port 3000
BASE=http://127.0.0.1:3000 node scripts/capture-landing-v2.mjs     # Rohaufnahmen -> public/landing/raw/
node scripts/build-phone-mockups-v2.mjs                            # Mockups      -> public/landing/mockups/
```

`SPRACHEN=de` und `SCHEMATA=light` beschränken die Aufnahme (zum Ausprobieren).
`raw/` ist nicht eingecheckt und geht nicht live; `mockups/` enthält die
fertigen WebP-Bilder mit Gehäuse und transparenten Ecken, 15 Ansichten ×
2 Schemata × 3 Sprachen.

Die Reihenfolge ist in Dreiergruppen sortiert (suchen, Haltestelle,
Verbindung, unterwegs, danach). Das Karussell der Landing Page zeigt zehn
Aufnahmen mit eigener Beschriftung: Suche, Schnellwahl, Abfahrten, Verbindungen,
Details, Fahrtbegleiter, Karte, Meldungen, Tarife und Fahrtenbuch. Die beiden
Pfeile schieben es um genau eine Kachel; mobil wischt es mit Snap. Kein Autoplay.

Die Verbindungssuche im Bild ist bewusst eine Fahrt mit Umstiegen (Bahnhof Mals
→ Bahnhof Innichen, zwei Umstiege): eine durchgehende Zugfahrt zeigte weder
Etappen noch die Kette der Linienbänder.

Jede Ansicht wird beim Aufnehmen geprüft (`zeigeNurWenn`, Vorschlagsliste,
Fahrzeug-Layer): ein Klick, der still fehlschlägt, erzeugt kein Bild, sondern
eine Warnung. Zwei Ansichten brauchen einen Standort (`umkreis` = „In der
Nähe", `schnellwahl` = Ring um den eigenen Punkt); dafür läuft je Sprache und
Schema ein zweiter Durchgang mit freigegebenen Geodaten. Der Fahrtbegleiter
entsteht aus einer echten Verbindung — ist gerade keine offen, bleibt das Bild
aus, statt einen anderen Zustand zu zeigen.

## API

| Route | Zweck |
|---|---|
| `GET /api/stops?q=` | Haltestellen ab 3 Zeichen |
| `GET /api/stops?coord=lon,lat` | nächste Haltestellen zu einer Koordinate |
| `GET /api/connections?from&to[&via]&date&time[&arr][&options]` | Verbindungen |
| `GET /api/departures?stop&limit` | Abfahrtsmonitor (auch `coord` + `radius`, `arrivals`, `modes`) |
| `GET /api/messages` | Verkehrsmeldungen |
| `GET /api/push` | öffentlicher VAPID-Schlüssel für Push-Abos |
| `POST /api/push` | Push-Abo (Subscription + Sprache) speichern |
| `DELETE /api/push` | Push-Abo entfernen |
| `POST /api/push/dispatch` | neue wichtige Meldungen versenden; mit `?test=1` eine Testnachricht (Bearer `CRON_SECRET`) |
| `POST /api/companion` | Fahrtbegleiter am Push-Abo anmelden (Plan + Zustand) |
| `PATCH /api/companion` | Phasenwechsel/Korrektur vom Gerät übernehmen |
| `DELETE /api/companion` | Fahrtbegleiter beenden |
| `POST /api/companion/dispatch` | aktive Begleiter prüfen und Ereignisse verschicken (Bearer `CRON_SECRET`) |
| `GET /api/map-pins?lat&lon&radius` | Haltestellen im Kartenausschnitt |
| `GET /api/stops/:id/platforms` | Steige/Gleise |
| `GET /api/vehicles` | Fahrzeugpositionen (SIRI-VM, Server-Cache 4 s, `no-store` zum Client) |
| `GET /api/trip-run?stop&tripKey&line` | Fahrzeugverlauf einer Fahrt |
| `GET /api/fares?from&to&date&time&index` | Fahrpreise zu einer gefundenen Verbindung |
| `GET /api/health` | Health inkl. EFA-Erreichbarkeit |

## Deep-Links

- `/?stop=<id>&name=<Name>&place=<Ort>&coord=<lon,lat>` — öffnet die Abfahrten
  dieser Haltestelle (Ziel des Teilen-Knopfs in der Abfahrtsliste).
  Die Haltestelle steht vollständig im Link, weil kein Endpunkt sie allein
  über ihre ID auflöst.
- `/?from=<id>&to=<id>&date=&time=` — Verbindungs-Link aus der Detailansicht.
  Die Haltestellen stehen vollständig im Link (`fromName`, `fromPlace`,
  `fromCoord`, dasselbe für `to`), weil kein Endpunkt sie allein über die ID
  auflöst. Dazu `arr=1` bei Ankunftssuche, `routeType`, `maxChanges`,
  `walkingSpeed`, `modes` und die Barrierefreiheits-Schalter — nur
  Nicht-Standard-Werte, damit der Link kurz bleibt. Die App baut die Suche
  beim Start daraus auf und führt sie direkt aus.

## EFA-Eigenheiten (dokumentiert und getestet)

- **Verbindungen:** `dateTime.rtTime` plus `controlled.delayMinutes`.
- **Abfahrten:** Echtzeit steht in `realDateTime`, *nicht* in `dateTime.rtTime`.
  Ohne dieses Feld keine Echtzeit — die UI sagt dann „keine Echtzeit".
- **Meldungen:** brauchen die `AIXMLReduction`-Flags des separaten
  trafficMessages-Clients; `low`-Prioritäten werden ausgeblendet (41 statt 55).
- **Früher/Später:** *nicht* über die EFA-Session — die existiert mit
  `odvMacro` nicht (`sessionID=0`). Jede Seite ist eine eigene Suche mit um
  eine Stunde verschobenem Fenster (`lib/shiftDateTime`, `PAGE_MINUTES`).
- **Steige:** Area 0–9 Bus, 40–49 Seilbahn, 50–59 Zug, 90–99 Fußweg.
  Der Name ist oft nur ein Kürzel („C“, „1“) oder gar nichts: EFA liefert bei
  Steigen ohne Namen einen leeren String oder „-“. Beides bedeutet „kein
  Name“ — dann zeichnet die Karte nur die Kugel, ohne Text.
- **Steig-Ebene (Karte):** Klick auf eine Haltestelle oder Abfahrten einer
  Haltestelle holt die Stop-Struktur und zeichnet deren Steige — dünn
  punktierte Linie (`1 6`) von der Haltestelle zum Steig, dort die Kugel in
  der Gattungsfarbe (`src/components/map/librePlatforms.ts`). Gezeigt wird immer nur
  die gewählte Haltestelle; die Ebene liegt über den Haltestellen (600) und
  unter dem Popover (700), die Steige selbst sind nicht interaktiv.
- **Ortsnamen:** EFA mischt Sprachen (Haltestellen deutsch, Straßen/POIs teils
  italienisch). Der deutsche Ort kommt ausschließlich aus EFA selbst — aus
  `mainLoc` der Haltestellen, verknüpft über `omc` (`src/lib/efaPlace.ts`).
  Keine eigene Übersetzungstabelle.

## Echtzeit-Vertrag

```ts
type Punctuality = { kind: "known"; delayMin: number } | { kind: "unknown" };
```

„pünktlich" darf nur bei `kind === "known"` erscheinen. Das ist per Typ
erzwungen, nicht per Konvention — siehe `docs/adr/0004`.

## Qualität

- 460 Unit-/Komponententests (Vitest + Testing Library)
- 26 E2E-Szenarien je Projekt (Desktop + Mobile, Playwright), inkl. axe-Audit
  (`e2e/a11y.spec.ts`, WCAG 2.1/2.2 AA, `target-size` begründet ausgenommen).
  Die Auskunft wird über `e2e/helpers/app.ts` (`/de/fahrplan`) angesteuert;
  Kartenklicks laufen über `e2e/helpers/map.ts` (`__stops` + `map.project`,
  Treffer über `__hit`).
- TypeScript strict, ESLint ohne Errors
- CI-Workflow: typecheck → lint → test → build

## Dokumentation

- `docs/adr/` — Architekturentscheidungen
- `CONTRIBUTING.md` — Fixtures erfassen, Testpflichten, Commit-Stil
