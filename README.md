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

## Betrieb (Docker)

```bash
docker compose build
docker compose up -d --no-build
```

Läuft als Container `fahrplan-produkt-app` auf Port **3210** (intern 3000),
öffentlich unter `https://fahrplan.fugjoo.com`. Health: `GET /api/health`
(prüft auch die EFA-Erreichbarkeit).

- `EFA_BASE_URL` — EFA-Basis (Default `https://efa.sta.bz.it/app`)
- `CACHE_DB_PATH` — SQLite-Datei des TTL-Caches (Volume `cache-data`)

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

## API

| Route | Zweck |
|---|---|
| `GET /api/stops?q=` | Haltestellen ab 3 Zeichen |
| `GET /api/stops?coord=lon,lat` | nächste Haltestellen zu einer Koordinate |
| `GET /api/connections?from&to[&via]&date&time[&arr][&options]` | Verbindungen |
| `GET /api/connections/page?…` | frühere/spätere — von der App **nicht** genutzt (Paging läuft über Fenster-Verschiebung) |
| `GET /api/departures?stop&limit` | Abfahrtsmonitor (auch `coord` + `radius`, `arrivals`, `modes`) |
| `GET /api/messages` | Verkehrsmeldungen |
| `GET /api/map-pins?lat&lon&radius` | Haltestellen im Kartenausschnitt |
| `GET /api/stops/:id/platforms` | Steige/Gleise |
| `GET /api/health` | Health inkl. EFA-Erreichbarkeit |

## Deep-Links

- `/?stop=<id>&name=<Name>&place=<Ort>&coord=<lon,lat>` — öffnet die Abfahrten
  dieser Haltestelle (Ziel des Teilen-Knopfs in der Abfahrtsliste).
  Die Haltestelle steht vollständig im Link, weil kein Endpunkt sie allein
  über ihre ID auflöst.
- `/?from=<id>&to=<id>&date=&time=` — Verbindungs-Link aus der Detailansicht
  trägt derzeit nur IDs; er öffnet die App, stellt die Suche aber noch nicht
  wieder her (offen).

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

- 159 Unit-/Komponententests (Vitest + Testing Library)
- 22 E2E-Tests über Desktop und Mobile (Playwright), inkl. axe-Audit
  (`e2e/a11y.spec.ts`, WCAG 2.1/2.2 AA, `target-size` begründet ausgenommen)
- TypeScript strict, ESLint ohne Warnungen
- CI-Workflow: typecheck → lint → test → build

## Dokumentation

- `docs/adr/` — Architekturentscheidungen
- `CONTRIBUTING.md` — Fixtures erfassen, Testpflichten, Commit-Stil
