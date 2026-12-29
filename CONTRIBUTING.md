# Mitmachen

## Vor der ersten Änderung

```bash
npm ci
cp .env.example .env.local
npm run typecheck && npm run lint && npm test
```

Wenn `npm test` rot ist, ist das ein Blocker – nicht ein Kommentar im Commit.
Für E2E startet `playwright.config.ts` den Dev-Server selbst
(`node scripts/e2e-server.mjs`); Playwright-Browser müssen installiert sein.

## Fixtures statt Erinnerung

EFA-Verhalten ist oft kontraintuitiv: drei Echtzeit-Felder, sprachgemischte
Ortsnamen, Steige ohne Namen. Nichts davon wird aus dem Gedächtnis kodiert.

```bash
curl -sS "https://efa.sta.bz.it/app/XML_DM_REQUEST?...&outputFormat=JSON" \
  -o src/efa/__fixtures__/dm.<fall>.json
```

Die Fixture wird eingecheckt und im Mapper-Test referenziert.
`contracts/fixtures/` enthält die gemappte API-Antwort, wie ein Client sie
sieht; sie wird mit `npx vitest run -u src/efa/__tests__/contractFixtures.test.ts`
erzeugt und von der E2E-Suite als Mock benutzt.

## Testpflichten

| Änderung | Pflicht |
|---|---|
| Mapper oder Domain-Regel | Unit-Test mit EFA-Fall als Fixture |
| neue API-Route | Integrationstest + Zod-Schema |
| Komponentenverhalten | Testing Library |
| Nutzerfluss | Playwright-Spec in `e2e/` |
| neuer Token oder Text | `tokens.test.ts` bzw. `catalog.test.ts` bleibt grün |
| Android-Screen oder -Zustand | Compose-Test; bei sichtbarer Änderung Golden neu abgenommen |
| Android-Domain-Regel | Unit-Test in `android/app/src/test` |

## Design-Sheet

Das Handbuch ist generiert, nie getippt:

```bash
npm run design:check     # Katalog, Exporte, Screenshots, Vite-Build (ohne PDF)
npm run design:sheet     # schreibt docs/design/design-sheet.pdf
npm run design:sheet -- --shots   # zusätzlich Seiten-PNGs nach /tmp/opencode
```

Modul-Liste: `tools/design-sheet/lib/catalog.json`. Ein Modul, das dort als
`live` steht, muss als Datei existieren und den genannten Export haben – sonst
bricht der Build. Nach einer Token- oder Moduländerung wird das PDF im selben
Commit neu gebaut. `docs/design/README.md` beschreibt den Aufbau.

## Android-Prototyp

Der native Prototyp liegt in `android/` und wird getrennt geprüft. Debug liest
gebündelte Fixtures, Release die API; kein Test spricht mit EFA.

```bash
npm run check:android-map
npm run gen:android-theme -- --check
npm run sync:contract-fixtures -- --check
(cd android && ./gradlew testDebugUnitTest testReleaseUnitTest)
(cd android && ./gradlew verifyScreenshots)
(cd android && ./gradlew assembleDebug lintDebug)
```

Screenshot-Goldens liegen eingecheckt unter
`android/app/src/testDebug/screenshots/`. Nach einer UI-Änderung: `verify`
laufen lassen, Ist-Bilder ansehen, bewusst `recordScreenshots
-Pscreenshot.record`, PNG-Diff prüfen, erneut `verify`. Ein geändertes Golden
gehört in denselben Commit. Details: `docs/testing-android.md`.

## Vertrag zum nativen Client (`contracts/`)

`contracts/openapi.yaml` beschreibt die API (aus den Zod-Schemata erzeugt,
Wächter: `src/app/api/__tests__/openapi.test.ts`). `contracts/fixtures/` hält
je eine echte Antwort für Verbindungen, Abfahrten und Fahrzeuge — die E2E-Suite
spielt sie als Mock ein, das Design-Sheet zeigt sie als Beispieldaten.

Der frühere Ordner `shared/` mit Tokens, Texten und Paritätsdatei ist entfallen:
er war die Vorlage für den alten nativen Client, der neu aufgesetzt wird.
Tokens und Texte stehen wieder an genau einer Stelle — `src/styles/tokens.css`
und `src/i18n/messages/*.ts`.

## Commit-Stil

`type(scope): summary` – deutsch, ohne Umlaute im Subject.

Beispiele: `feat(api): fahrradmitnahme im filter`, `fix(e2e): karte nach theme`,
`docs(adr): kamera als fahrt`, `test(mappers): steig ohne namen`.

Ein Commit = eine Sache. Vor dem Commit:

```bash
npm run typecheck && npm run lint && npm test
```

## PR-Checkliste

- [ ] Die Änderung hat einen Test (Unit, Integration oder E2E).
- [ ] Keine Farb-Literale außerhalb `src/styles/tokens.css`.
- [ ] Icons nur über `components/ui/Icon` mit Namen aus `lucide.ts`.
- [ ] Ortsnamen kommen aus EFA, nicht aus einer Tabelle.
- [ ] „Pünktlich“ nur bei `Punctuality.kind === "known"`.
- [ ] Neue Persistenz unter `fahrplan:*` (`src/lib/storageKeys.ts`).
- [ ] Back-Geste schließt die neue Ebene (`useBackLayer`).
- [ ] Token- oder Moduländerung: Design-Sheet im selben Commit neu gebaut.
- [ ] Keine Secrets, keine `.env.local`, keine Rohaufnahmen im Commit.

## Wegwerfzeug

Mitschnitte, Screenshots und Debug-Skripte gehören nach `/tmp/opencode`, nicht
ins Repo. `data/`, `.next/`, `test-results/` und `public/landing/raw/` sind
generiert.
