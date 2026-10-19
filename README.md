# sta-mbk-app

Fahrplan-Frontend für Südtirols öffentliche Verkehrsmittel: Verbindungen,
Abfahrten und aktuelle Meldungen aus dem EFA-Server der STA.

Rebuild des Prototyps `~/projects/sta-mbk-ui` mit klarer Schichtung,
typisiertem Echtzeitmodell und durchgehenden Tests.

## Schnellstart

```bash
npm ci
npm run dev          # http://localhost:3000
npm test             # Unit- und Komponententests
npm run test:e2e     # Playwright, Desktop + Mobile
npm run build && npm start
```

Der Dienst läuft auf diesem Host als `sta-mbk-app.service` (systemd, Port 3200):

```bash
systemctl --user status sta-mbk-app
systemctl --user restart sta-mbk-app
```

## Architektur

```
src/efa/          EFA-Wire-Format: client, endpoints, mappers, Fixtures
src/domain/       reine Typen und Regeln (kein EFA, kein React)
src/server/       Use-Cases + SQLite-TTL-Cache
src/app/api/      dünne Route Handler (Zod → Use-Case → JSON)
src/components/   UI nach Domäne (search, results, detail, departures, messages, map, shell, ui)
```

**Abhängigkeitsrichtung:** `domain` kennt niemanden, `efa` mappt hinein,
`components` konsumiert nur Domain-Typen. Wire-Formate verlassen `efa/` nie.

## API

| Route | Zweck |
|---|---|
| `GET /api/stops?q=` | Haltestellen ab 3 Zeichen |
| `GET /api/connections?from&to[&via]&date&time[&arr][&options]` | Verbindungen |
| `GET /api/connections/page?session&request&dir` | frühere/spätere |
| `GET /api/departures?stop&limit` | Abfahrtsmonitor |
| `GET /api/messages` | Verkehrsmeldungen |
| `GET /api/map-pins?lat&lon&radius` | Haltestellen im Kartenausschnitt |
| `GET /api/stops/:id/platforms` | Steige/Gleise |
| `GET /api/health` | Health inkl. EFA-Erreichbarkeit |

## EFA-Eigenheiten (dokumentiert und getestet)

- **Verbindungen:** `dateTime.rtTime` plus `controlled.delayMinutes`.
- **Abfahrten:** Echtzeit steht in `realDateTime`, *nicht* in `dateTime.rtTime`.
  Ohne dieses Feld keine Echtzeit — die UI sagt dann „keine Echtzeit".
- **Meldungen:** brauchen die `AIXMLReduction`-Flags des separaten
  trafficMessages-Clients; `low`-Prioritäten werden ausgeblendet (41 statt 55).
- **Paging:** `tripNext`/`tripPrev` brauchen die Session der vorherigen Anfrage.
- **Steige:** Area 0–9 Bus, 40–49 Seilbahn, 50–59 Zug, 90–99 Fußweg.

## Echtzeit-Vertrag

```ts
type Punctuality = { kind: "known"; delayMin: number } | { kind: "unknown" };
```

„pünktlich" darf nur bei `kind === "known"` erscheinen. Das ist per Typ
erzwungen, nicht per Konvention — siehe `docs/adr/0004`.

## Qualität

- 67 Unit-/Komponententests (Vitest + Testing Library)
- 10 E2E-Tests über Desktop und Mobile (Playwright)
- TypeScript strict, ESLint ohne Ausnahmen für `any`
- CI-Workflow: typecheck → lint → test → build

## Dokumentation

- `docs/adr/` — Architekturentscheidungen
- `CONTRIBUTING.md` — Fixtures erfassen, Testpflichten, Commit-Stil
- Design-Spec: `~/.openclaw/workspace/docs/superpowers/specs/2026-10-18-sta-mbk-app-design.md`
- Implementierungsplan: `~/.openclaw/workspace/docs/superpowers/plans/2026-10-18-sta-mbk-app.md`
