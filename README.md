# fahrplan·südtirol

Fahrplan-Frontend für Südtirols öffentliche Verkehrsmittel: Verbindungen, Abfahrten
und aktuelle Meldungen aus dem EFA-Server der STA. Next.js 15 (App Router),
React 19, TypeScript strict, Tailwind 4.

Das Produkt ist der Nachfolger des Prototyps `sta-mbk-app` (siehe
`docs/adr/0005`). Die Schichtung, das typisierte Echtzeitmodell und die
Ortsnamen aus EFA sind die tragenden Entscheidungen (ADR 0004 und 0006).

## Schnellstart

```bash
npm ci
cp .env.example .env.local   # ausfüllen, keine Secrets einchecken
npm run dev                  # http://localhost:3000
npm run typecheck            # tsc + strenge Index-Regel
npm run lint
npm test                     # Vitest, ein Lauf
npm run test:e2e             # Playwright, Desktop + Mobile (inkl. axe)
npm run build                # next build
```

Der Dev-Server startet ohne EFA-Zugang; die Auskunft braucht ihn. Die Karte
braucht keinen Key: `npm run dev` holt vorher die Kacheln (`fetch:tiles`,
einmalig ~60 MB aus dem Release-Asset) nach `public/tiles/`.

## Architektur

```
src/efa/        EFA-Wire-Format: Client, Endpunkte, Mapper, Fixtures
src/domain/     reine Typen und Regeln (kein EFA, kein React)
src/server/     Use-Cases, TTL-Cache, Push- und Begleiter-Store
src/app/api/    dünne Route Handler (Zod → Use-Case → JSON)
src/hooks/      Zustand und Datenabruf (React Query)
src/lib/        Helfer ohne UI (Datum, Label, Text, Geo)
src/components/ UI nach Domäne, Primitives in ui/
contracts/      API-Vertrag: openapi.yaml und Beispielantworten
android/        nativer Prototyp (Kotlin, Compose, Hilt, Navigation 3)
tools/          Design-Sheet (eigenes Vite-Projekt)
```

**Abhängigkeitsrichtung:** `domain` kennt niemanden, `efa` mappt hinein,
`components` konsumiert nur Domain-Typen. Wire-Formate verlassen `efa/` nie.
Braucht die UI ein Feld, gehört es in `domain/` und wird im Mapper gesetzt.

## Seiten

Die App liegt unter `/<locale>`: `/de`, `/it`, `/en`. Die Middleware setzt die
Sprache nach Cookie und Browsersprache, Rückfall ist Englisch.

- **Auskunft** — die App (`/de/fahrplan`, `/it/orari`, `/en/timetable`)
- **Landing Page** — `/<locale>/landing`: Hero, sieben Abschnitte, Ring-Suche,
  echte Aufnahmen im Karussell
- **404** — `/<locale>/not-found`, dreisprachig

**Theme:** `fahrplan-theme` (`system`/`light`/`dark`), gesetzt vor dem ersten
Bild; die Karte folgt über einen MutationObserver.

**PWA:** ein Manifest je Sprache
(`src/app/[locale]/manifest.webmanifest/route.ts`), `start_url` ist die
Auskunft, `scope` ist `/`. Die Auskunftsseiten müssen statisch bleiben, sonst
landet der Manifest-Link im `<body>` und Chrome bietet keine Installation an.

**Push:** Beim Start wird zusammen mit der Ortung die Push-Berechtigung
angefragt. Wichtige Meldungen (`high`/`veryHigh`) kommen auch bei geschlossener
App an (`public/sw.js`, Upstash Redis, VAPID). Der Fahrtbegleiter meldet
zusätzlich Vorlauf, Umstieg, Ausfall und Ankunft.

**Fahrtbegleiter:** Ein reiner Reducer (`src/domain/companion.ts`) verfolgt die
Fahrt; die Position bleibt im Gerät. Die Vollansicht ersetzt die Suchspalte
bzw. mobil das Blatt und zeigt den nächsten Schritt, die gewählte Etappe als
Perlenkette und den Kompass (ADR 0007).

**Fahrtenbuch:** Jede am Ziel angekommene Fahrt landet einmalig lokal unter
`fahrplan:journey`; Bilanz und Abzeichen werden daraus abgeleitet. Kein Konto,
kein Server.

## API

| Route | Zweck |
|---|---|
| `GET /api/stops?q=` | Haltestellen ab 3 Zeichen |
| `GET /api/stops?coord=lon,lat` | nächste Haltestellen zu einer Koordinate |
| `GET /api/connections?from&to[&via]&date&time[&arr][&options]` | Verbindungen |
| `GET /api/departures?stop&limit` | Abfahrtsmonitor (auch `coord` + `radius`, `arrivals`, `modes`) |
| `GET /api/messages` | Verkehrsmeldungen |
| `GET /api/map-pins?lat&lon&radius` | Haltestellen im Kartenausschnitt |
| `GET /api/stops/:id/platforms` | Steige/Gleise |
| `GET /api/vehicles` | Fahrzeugpositionen (SIRI-VM, Client 30 s, Server-Cache 4 s) |
| `GET /api/trip-run?stop&tripKey&line` | Fahrzeugverlauf einer Fahrt |
| `GET /api/fares?from&to&date&time&index` | Fahrpreise zu einer Verbindung |
| `GET /api/push` | öffentlicher VAPID-Schlüssel |
| `POST /api/push` | Browser-Abo speichern |
| `DELETE /api/push` | Browser-Abo entfernen |
| `POST /api/push/dispatch` | wichtige Meldungen senden (Bearer `CRON_SECRET`, `?test=1`) |
| `POST /api/companion` | Fahrtbegleiter am Abo anmelden |
| `PATCH /api/companion` | Phasenwechsel/Korrektur vom Gerät |
| `DELETE /api/companion` | Fahrtbegleiter beenden |
| `POST /api/companion/dispatch` | Begleiter prüfen und Ereignisse senden (Bearer Secret) |
| `POST /api/devices` | native Push-Registrierung (Android) |
| `PATCH /api/devices/:deviceId` | Gerät aktualisieren |
| `DELETE /api/devices/:deviceId` | Gerät entfernen |
| `GET /api/health` | Health inkl. EFA-Erreichbarkeit (503, wenn EFA fehlt) |

Neue Routen: Zod-Schema, Use-Case in `src/server/usecases/`, Integrationstest
und ein Eintrag in dieser Tabelle. Cache-Header gehören in `src/lib/http.ts`.
Jede Route wird mit `withStats("<name>", handler)` umschlossen (ADR 0011).

## Nutzungsstatistik

`/analytics` zeigt anonyme Tagesaggregate: Anfragen je Route, Verbindungssuchen,
Abfahrtsaufrufe, häufigste Haltestellen, den Weg von der Suche bis zur
Ankunft, Sprachen und ein
Wochentag×Stunde-Raster. Dazu den Live-Stand aus Begleiter-, Push- und
Geräte-Store. `GET /analytics/report?range=7` liefert dieselben Zahlen als JSON.

Gezählt wird im Server (`src/server/stats/`), gebündelt über `after()` und
gespeichert in Upstash Redis. Keine IP, kein User-Agent, kein Cookie, kein
Suchtext, keine Zeile pro Anfrage; Besucher nur als HyperLogLog über ein
Tagessalz. Aufbewahrung 90 Tage (`STATS_RETENTION_DAYS`). Die Seite ist nicht
verlinkt, trägt `noindex` und steht in `robots.txt`; ein Passwort gibt es
bewusst nicht (ADR 0011).

Die Landing Page nutzt dieselben API-Routen und schickt `source=landing`. Ihre
Haltestellen und Verbindungen stehen im Dashboard in einer eigenen Karte und
nicht in der App-Rangliste.

**Wichtig beim Lesen:** Antworten mit `s-maxage` beantwortet der CDN-Cache,
ohne die Funktion aufzurufen. Die Zahlen sind Untergrenzen.

## Deep-Links

- `/?stop=<id>&name=<Name>&place=<Ort>&coord=<lon,lat>` — Abfahrten dieser
  Haltestelle (Ziel des Teilen-Knopfs).
- `/?from=<id>&to=<id>&date=&time=` — Verbindung; dazu `fromName`, `toName`,
  `fromPlace`, `toPlace`, `fromCoord`, `toCoord`, `arr=1`, `routeType`,
  `maxChanges`, `walkingSpeed`, `modes` und die Barrierefreiheits-Schalter.
  Nur Nicht-Standard-Werte stehen im Link, damit er kurz bleibt.

## EFA-Eigenheiten (dokumentiert und getestet)

- **Verbindungen:** `dateTime.rtTime` plus `controlled.delayMinutes`.
- **Abfahrten:** Echtzeit steht in `realDateTime`, **nicht** in
  `dateTime.rtTime`. Fehlt sie, sagt die UI „keine Echtzeit“.
- **Meldungen:** brauchen die `AIXMLReduction`-Flags des separaten
  trafficMessages-Clients; `low` wird ausgeblendet.
- **Früher/Später:** keine EFA-Session (`sessionID=0`), sondern je Seite eine
  eigene Suche mit verschobenem Fenster (`lib/shiftDateTime`).
- **Steige:** Area 0–9 Bus, 40–49 Seilbahn, 50–59 Zug, 90–99 Fußweg. Namen
  sind oft nur ein Kürzel oder leer („-“): dann nur die Kugel, kein Text.
- **Ortsnamen:** ausschließlich aus EFA (`mainLoc`, `STOP_NAME_WITH_PLACE`,
  verknüpft über `omc`). Keine eigene Übersetzungstabelle.
- **HTML aus EFA:** wird vor dem Rendern sanitisiert (`src/efa/sanitize.ts`);
  Links bekommen `target="_blank" rel="noopener noreferrer"`.

## Echtzeit-Vertrag

```ts
type Punctuality = { kind: "known"; delayMin: number } | { kind: "unknown" };
```

„pünktlich“ darf nur bei `kind === "known"` erscheinen. Das ist per Typ
erzwungen, nicht per Konvention (ADR 0004).

## Betrieb

**Primär Vercel** (Region `fra1`,
`https://fahrplan-suedtirol.vercel.app`). `fahrplan.fugjoo.com` leitet dorthin um
und wird abgeschaltet.

```bash
vercel deploy --prod --yes
```

Auf Vercel gibt es keine gemeinsame Platte: die Lese-Routen schicken
`Cache-Control: public, s-maxage=<TTL>, stale-while-revalidate=<TTL>`
(`cachedJson`); der Prozess-Cache ist flüchtig. Push-Abos, Meldungsstand und
Fahrtbegleiter liegen in Upstash Redis.

**Sekundär Docker** (Container `fahrplan-suedtirol-app`, Port 3210):

```bash
docker compose build
docker compose up -d --no-build
```

Der Build nutzt `npm run build:ci` (`CACHE_DB_PATH=/tmp/...`), sonst kollidiert
er mit dem laufenden Container. `scripts/deploy.sh` prunt nach dem Build.

**Umgebung:** vollständig in `.env.example`. Die wichtigsten Variablen:
`EFA_BASE_URL`, `CACHE_DB_PATH`, `SIRI_BASE_URL`,
`VAPID_*`, `FCM_SERVICE_ACCOUNT`, `UPSTASH_REDIS_REST_*` (bzw. `KV_REST_API_*`),
`PUSH_STORE_PATH`, `PUSH_DEVICE_STORE_PATH`, `COMPANION_STORE_PATH`,
`STATS_ENABLED`, `STATS_RETENTION_DAYS`, `STATS_FLUSH_MS`, `STATS_FLUSH_EVENTS`,
`CRON_SECRET`, `COMPANION_CRON_SECRET`.

Der Minutentakt des Fahrtbegleiters läuft über den Host-Cron
(`scripts/companion-watch.sh`, Secret aus `~/.config/fahrplan-companion.env`).
GitHub Actions stößt alle 10 Minuten den Meldungsversand und den Begleiter an.

## Karte

Maplibre ist die einzige Engine. `NavigationControl` und `GeolocateControl`
sind nativ; die App baut keine eigenen Kartenknöpfe. Jede Kamerabewegung geht
über `camera/apply.ts` (`flyTo`, curve 1.42, speed 1.8). Quellen und Layer
liegen in `addLayers()`, weil `setStyle` sie sonst entfernt und `load` danach
nie wieder feuert. Details: ADR 0008 und 0009.

## Android-Prototyp

`android/` ist der native Prototyp (Kotlin, Compose, Hilt, Navigation 3): ein
Vertical Slice aus Suche → Ergebnisliste im persistenten Blatt → Detail,
adaptiv ab 600 dp (Liste und Detail nebeneinander). **Debug liest gebündelte
Fixtures, Release die API** (`contracts/openapi.yaml`); im Modul liegt kein
Secret.

```bash
(cd android && ./gradlew testDebugUnitTest testReleaseUnitTest)
(cd android && ./gradlew verifyScreenshots)
(cd android && ./gradlew assembleDebug)
```

79 Screenshot-Goldens unter `android/app/src/testDebug/screenshots/`
(Roborazzi: Matrix 400/610/900 × 400/500/1000 dp plus Dunkelmodus,
1,5-fache Schrift und de/it/en). Details, Redroid-Abnahme und CI:
`docs/testing-android.md`.

## Qualität

- 1.315 Unit-/Komponententests in 198 Dateien (Vitest + Testing Library)
- 33 E2E-Specs (Desktop + Mobile, Playwright), inkl. axe-Audit
- TypeScript strict, ESLint ohne Errors
- CI: `typecheck → lint → test → build → design:check`
- Android: Unit-Tests für Debug und Release, 79 Screenshot-Goldens, Lint und
  `assembleDebug` in `.github/workflows/android.yml`
- `npm run design:sheet` baut das Design-System-Handbuch
  (`docs/design/design-sheet.pdf`)

## Dokumentation

- `docs/adr/` — Architekturentscheidungen (Index in `docs/adr/README.md`)
- `docs/design/` — Design-System-Handbuch, 29 Seiten, generiert
- `docs/testing-android.md` — Android-Tests, Screenshot-Goldens, Redroid-Abnahme
- `CONTRIBUTING.md` — Fixtures, Tests, Commits, PR-Checkliste
- `AGENTS.md` — Regelkarte für Agenten und Reviewer
- `contracts/openapi.yaml` — API-Vertrag zum nativen Client
