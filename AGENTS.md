# AGENTS.md — fahrplan·südtirol

Regelkarte für Agenten und Reviewer. Das Produkt steht im `README.md`, der
Workflow in `CONTRIBUTING.md`, die Begründungen in `docs/adr/`. Diese Datei
nennt nur, was man beim Ändern nicht übersehen darf.

## Kommandos

```bash
npm run dev            # http://localhost:3000
npm run typecheck      # tsc --noEmit, dann tsconfig.strict.json
npm run lint
npm test               # Vitest, ein Lauf
npm run test:e2e       # Playwright, Desktop + Mobile, inkl. axe
npm run build          # next build
npm run design:check   # Design-Sheet: Katalog + Vite-Build, ohne PDF
npm run design:sheet   # PDF nach docs/design/design-sheet.pdf

(cd android && ./gradlew testDebugUnitTest testReleaseUnitTest)  # Android
(cd android && ./gradlew verifyScreenshots)  # Screenshot-Goldens
```

Vor jedem Commit: `typecheck`, `lint`, `test` grün. Ein roter Test ist ein
Blocker, kein Kommentar im Commit. Bei Änderungen in `android/` zusätzlich die
beiden Gradle-Zeilen (Details: `docs/testing-android.md`).

**`noUncheckedIndexedAccess` gilt für den Anwendungscode.**
`tsconfig.strict.json` prüft `src/**` mit der strengeren Regel: `liste[i]` ist
`T | undefined`. Tests sind ausgenommen, weil sie Fixtures bauen.

## Schichtung — nicht umgehen

```
src/efa/        EFA-Wire-Format: Client, Endpunkte, Mapper, Fixtures
src/domain/     reine Typen und Regeln (kein EFA, kein React)
src/server/     Use-Cases, TTL-Cache, Push- und Begleiter-Store
src/app/api/    dünne Route Handler (Zod → Use-Case → JSON)
src/hooks/      Zustand und Datenabruf (React Query)
src/lib/        Helfer ohne UI
src/components/ UI nach Domäne
android/        nativer Prototyp: Compose, Fixtures, Screenshot-Goldens
```

Abhängigkeiten zeigen in eine Richtung: `domain` kennt niemanden, `efa` mappt
hinein, `components` konsumiert nur Domain-Typen. **Wire-Formate verlassen
`efa/` nie.** Braucht die UI ein Feld, gehört es in `domain/` und wird im Mapper
gesetzt — nicht als `any` durchgereicht.

`android/` ist ein eigener Baum und teilt mit dem Web nur `contracts/`
(OpenAPI und Fixtures). Kein Kotlin importiert Web-Code und umgekehrt.

Neue EFA-Felder erst als Fixture festhalten, dann mappen. Nichts aus dem
Gedächtnis über EFA-Verhalten kodieren.

## Harte Regeln

- **Pünktlichkeit:** „pünktlich“ nur bei `Punctuality.kind === "known"`.
  Erzwungen durch die Union (ADR 0004) — nicht mit `delayMin === 0` abkürzen.
- **Farben:** keine Farb-Literale außerhalb `src/styles/tokens.css`. Kein
  `text-white`/`bg-white` (Test: `src/styles/__tests__/no-raw-colors.test.ts`).
  Schrift auf farbiger Fläche über `--on-line`, `--on-delay`, `--on-cancel`.
  Neue Tokens in **beiden** Themes definieren.
- **Icons:** nur über `components/ui/Icon` mit Namen aus `lucide.ts`
  (`scripts/import-lucide.mjs` ist die Quelle der Liste).
- **Ortsnamen:** nur aus EFA (`mainLoc`, `STOP_NAME_WITH_PLACE`, über `omc`
  verknüpft — ADR 0006). Keine Übersetzungstabelle.
- **Persistenz:** `localStorage` unter `fahrplan:*`
  (`src/lib/storageKeys.ts`), Theme unter `fahrplan-theme`, Begleiter unter
  `fahrplan:companion`. Frühere `sta-mbk:*`-Keys werden beim Lesen migriert.
  Keys sind Vertrag (ADR 0003) — nicht ohne Migration umbenennen.
- **Abfahrts-Echtzeit:** steht in `realDateTime`, nicht in `dateTime.rtTime`.
  Fehlt sie, sagt die UI „keine Echtzeit“.
- **Früher/Später:** keine EFA-Session, sondern je Seite eine Suche mit
  verschobenem Zeitfenster (`lib/shiftDateTime`, `PAGE_MINUTES`).
- **HTML aus EFA:** vor dem Rendern sanitisieren (`src/efa/sanitize.ts`). Kein
  `dangerouslySetInnerHTML` ohne Bereinigung.
- **API:** Route Handler bleiben dünn (Zod → ein Use-Case → `cachedJson`).
  Cache-Header in `src/lib/http.ts`, nicht in der Route.

## Nutzungsstatistik (ADR 0011)

- **Nur Aggregate.** Tageszähler `art|schlüssel` plus Wochentag×Stunde. Kein
  Rohdaten-Log, kein Zeitstempel pro Anfrage, kein Suchtext (darin können
  Adressen stehen), keine IP und kein User-Agent. Haltestellennamen kommen aus
  EFA, nicht aus dem Tipptext.
- **Jede Route läuft durch `withStats("<name>", handler)`.** Neue Routen
  zusätzlich in `ROUTE_LABELS` eintragen; der Wächter-Test
  (`src/server/stats/__tests__/instrumentation.test.ts`) prüft beides.
- **Der Fahrzeug-Poller zählt nicht.** `/api/vehicles` läuft im Hintergrund und
  ist keine Nutzung; `withStats` überspringt ihn, der Bericht ignoriert auch
  alte Zähler.
- Detailzähler gehören in `src/server/stats/track.ts`, nicht als freier String
  in den Handler. Neue Anzeigenamen in `routes.ts`.
- **Landing Page getrennt halten:** ihre Abrufe tragen `source=landing`; die
  Zähler bekommen das Präfix `landing:` und erscheinen in einer eigenen Karte.
  Neue Landing-Abrufe über `liveDepartures`/`demoRoute` also immer mit dem
  Parameter.
- **Schreiben nie im Antwortpfad:** puffern, über `after()` bündeln
  (`STATS_FLUSH_MS`, `STATS_FLUSH_EVENTS`). Ein Fehler beim Flush darf keine
  Anfrage scheitern lassen.
- **Besucher:** HMAC aus IP und User-Agent mit Tagessalz (48 h) in einen
  HyperLogLog, nie den Digest speichern. `DNT`/`GPC` ausschalten.
- `/analytics` bleibt aus der Sprach-Middleware ausgenommen, unverlinkt,
  `noindex` (Header + `robots.txt`) und ungecacht. Kein Passwort — die Zahlen
  sind aggregiert und ohne Personenbezug.
- Zahlen sind Untergrenzen: der CDN-Cache beantwortet Anfragen ohne Funktion.

## Fahrtbegleiter (ADR 0007)

- Kern ist `src/domain/companion.ts`: ein reiner Reducer. **Keine Uhr, kein
  `fetch`, kein React** — `now` und `clockMin` kommen von außen.
- **Position bleibt im Gerät.** Die Geofence läuft nur bei sichtbarer Seite
  (`watchPosition`), wird nie gespeichert und nie an den Server geschickt. Der
  Server kennt nur Plan und Phasenstand (`forServer`).
- **Jeder GPS-Fix geht sofort durch den Reducer** (`positionOnly`); er
  aktualisiert die Geofence-Wechsel (Einstieg, Ankunft). Zeitgesteuerte
  Meldungen bleiben dem 25-s-EFA-Takt vorbehalten.
- Ankunft zählt erst nach `COMPANION.arriveDwellMs` (15 s) im Zielradius.
- `lastFromDistanceM` / `lastToDistanceM` werden nur mit einem gemessenen
  Abstand überschrieben; Auswertungen ohne Fix dürfen das Radius-Wissen nicht
  löschen. `atToSince` und `missedAt` bleiben ebenfalls lokal.
- **Fangradien sind versteckt und standardmäßig aus.** Langer Druck (550 ms)
  oder Doppeltipp auf den Standort-Knopf; der Doppeltipp nimmt den ersten Tipp
  zurück. Neuer Plan setzt sie wieder aus.
- **`tag` ist der Ereignisschlüssel.** Client und Server dürfen dasselbe
  Ereignis melden; das Gerät zeigt es nur einmal.
- **Keine SIRI-Refs mit EFA-IDs verknüpfen:** zwei Namensräume. Fortschritt nur
  aus dem EFA-Verlauf.
- Aufräumen: 15 Minuten nach dem Ziel, spätestens nach 24 Stunden. Neue
  Ereignisarten gehören in den Reducer, `src/lib/companionText.ts` und **alle
  drei** Sprachkataloge.
- **Plandatum zählt:** `companionLegOver` beendet eine Etappe, deren Tag vorbei
  ist (Mitternachtsfahrten laufen bis zur geplanten Ankunft). Server und
  `readCompanion` verwerfen solche Pläne, statt sie erneut anzumelden — sonst
  läuft ein Plan von vorgestern am Folgetag zur selben Uhrzeit weiter.
- Minutentakt: Host-Cron `scripts/companion-watch.sh` mit
  `COMPANION_CRON_SECRET`; der Dispatch-Endpunkt akzeptiert auch
  `CRON_SECRET`. Kein Secret ins Repo.

## Zurück-Taste

Jede offene Ebene bekommt einen History-Eintrag (`pushState` mit `__fpBack`,
gleiche URL). `popstate` schließt die oberste Ebene; Schließen per X/Escape baut
den Eintrag mit `history.go(-n)` ab. Kein Reload, kein Query-Parameter — die
Auskunftsseiten bleiben statisch.

- Immer den **logischen Zustand** registrieren (`useBackLayer(key, offen,
  close)`), nie die gerenderte Fläche. Dieselben Sheets existieren mobil und
  auf dem Desktop.
- `key` ist stabil und pro Ebene eindeutig; neue Ebenen in die Liste in
  `TimetableApp` (bzw. dorthin, wo der Zustand liegt).
- Bewusst keine Ebene: Blattstufe `peek`/`full`, `sheetPraesent` und `active`
  (Route auf der Karte).
- Details und Ebenen-Liste: ADR 0010; Tests:
  `src/lib/__tests__/backStack.test.ts`,
  `src/hooks/__tests__/useBackLayer.test.tsx`,
  `e2e/back-navigation.spec.ts`.

## Karte

- **Native Bedienung:** `NavigationControl` und `GeolocateControl` aus
  MapLibre, unten rechts über der Attribution (`useMapControls`). Keine
  nachgebauten Knöpfe, kein zweiter Standortpunkt (`showUserLocation: false`).
- **Kamera:** jede Bewegung über `camera/apply.ts`, `flyTo` mit `curve 1.42`
  und `speed 1.8`. Kein `maxDuration`, keine eigene `easing`, kein `essential`
  (sonst ignoriert MapLibre „Bewegung reduzieren“). `camera/decision.ts`
  entscheidet nur „nichts oder Fahrt“.
- **Kurs gehört zum Kamerastand:** `CameraPose.bearing`; Fokusrechnungen drehen
  ihren Versatz mit (`rotateOffset` in `camera/geometry.ts`). Auf einer
  gedrehten Karte liegt „rechts“ nicht im Osten — ohne das wandert der eigene
  Punkt beim Drehen aus der Mitte.
- **Folgen zentriert nach jeder Geste:** Klick, `dragend`, `rotateend`,
  `pitchend`, `zoomend`. Die Zwei-Finger-Gesten halten ihren Griffpunkt fest,
  nicht die Kartenmitte, und feuern kein `dragend`.
- **Nachziehen zoomt nicht:** ein Layoutwechsel (Sheet auf/zu) verschiebt die
  Karte höchstens in den sichtbaren Streifen, der Maßstab bleibt.
- **Einpassen nur bei neuer Strecke:** `useMapRoute` vergleicht
  `routeKey(points)`; ein Poll mit derselben Geometrie bewegt die Kamera nicht
  (sonst hebt jeder 25-s-Takt ein Heranzoomen wieder auf).
- **„Auf der Karte zeigen“** fährt mit `STOP_FOCUS_ZOOM` (16) heran und setzt
  das Standort-Folgen aus, bis der Standort-Knopf der Karte, der Kompass, der
  Standort-Knopf des Begleiters (Ortung aus/an) oder das Schließen des
  Begleiters es zurückholt. Der Merker gilt nur für die offene Ansicht.
- **`addLayers()` ist idempotent** und läuft beim ersten Start und nach jedem
  Stilwechsel. Quellen und Layer gehören dorthin, nicht in den `load`-Handler:
  `setStyle` räumt sie weg, und `load` feuert danach nie wieder.
- **Kein `if (!map.isStyleLoaded()) return;`** beim Themenwechsel — sonst geht
  der Wechsel verloren, wenn er während des Ladens kommt. An `load` hängen.
- **Einpassen:** `fitPadding.ts` ist die eine Regel für Einpassen und
  Fokusflüge; `effectiveLeft` und `MIN_ROUTE_STRIP` nicht umgehen.
- Mobil weichen die Knöpfe dem Blatt (`data-sheet`); Desktop immer sichtbar.
- ADR 0008 und 0009.

## PWA

Es gibt genau EIN Manifest:
`src/app/[locale]/manifest.webmanifest/route.ts`, verlinkt über
`metadata.manifest` im Layout. **Keine `src/app/manifest.ts` anlegen** — Next
nimmt file-based metadata vor dem Layout-Export, und die Wurzeldatei
überschreibt alle Sprachen.

- `start_url` ist die Auskunft je Sprache, ohne Query-Parameter.
- `scope: "/"` muss im Manifest stehen, sonst führt der Sprachwechsel aus dem
  Navigationsbereich.
- **Die Auskunftsseiten müssen statisch sein.** `await searchParams` oder ein
  `async`-Page-Modul macht sie dynamisch; dann streamt Next, der Manifest-Link
  landet im `<body>`, Chrome meldet `no-manifest`.
- Weiterleitungen gehören in `src/middleware.ts`.
- Prüfen: Chrome DevTools → Application → Manifest oder CDP
  `Page.getInstallabilityErrors`.

## Tests

| Änderung | Pflicht |
|---|---|
| Mapper oder Domain-Regel | Unit-Test, EFA-Fall als Fixture |
| neue API-Route | Integrationstest + Zod-Schema |
| Komponentenverhalten | Testing Library |
| Nutzerfluss | Playwright-Spec in `e2e/` |
| Token/Text | `tokens.test.ts` bzw. `catalog.test.ts` |
| Android-Domain-Regel | Unit-Test in `android/app/src/test` |
| Android-Screen oder -Zustand | Compose-Test; sichtbare Änderung: Screenshot-Golden |

Tests laufen gegen Fixtures, nie gegen das echte EFA. Kartenklicks lassen sich
nicht über das DOM prüfen (WebGL): `e2e/helpers/map.ts` projiziert `__stops` mit
`map.project()` und prüft den Treffer über `__hit`.

## Android (`android/`)

- **Debug = Fixtures, Release = API.** `FixtureTimetableRepository` liest
  `app/src/debug/res/raw/*.json` (bytegleich zu `contracts/fixtures/`,
  `npm run sync:contract-fixtures`), `DefaultTimetableRepository` spricht über
  Retrofit mit `BuildConfig.API_BASE_URL`. Kein Secret im Modul, kein Test im
  Netz.
- **Schichtung wie im Web:** `domain/` (reine Typen, kein Android), `data/`
  (DTO, Mapper, Repository), `feature/` (ViewModel und Screens), `ui/`
  (Theme, Navigation, Komponenten). DTOs verlassen `data/api/` nie.
- **Texte** in `res/values` (Englisch), `values-de`, `values-it`; **Farben**
  nur aus `ui/theme/GeneratedColors.kt`, erzeugt aus `src/styles/tokens.css`
  (`npm run gen:android-theme`). Keine Farb-Literale im Kotlin-Code.
- **UI-Tests liegen in `testDebug`**, weil `ui-test-manifest` nur in Debug
  verfügbar ist; `testReleaseUnitTest` deckt Domain und Netz-Repository ab
  (`android.onlyEnableUnitTestForTheTestedBuildType=false`).
- **Screenshots: Roborazzi, nicht das Preview-Plugin.** Das offizielle
  Screenshot-Plugin findet unter AGP 9.0.1 keine Previews; kein AGP-Upgrade nur
  dafür. Goldens liegen in `app/src/testDebug/screenshots/` und sind
  eingecheckt. `testDebugUnitTest` prüft sie (fehlendes Bild = Fehler),
  `recordScreenshots -Pscreenshot.record` schreibt sie neu. Nach dem Schreiben
  die Bilder ansehen, dann erneut `verifyScreenshots`.
- **Matrix:** zentrale Screens 400/610/900 dp × 400/500/1000 dp; dazu
  Dunkelmodus, `fontScale = 1.5`, `de/it/en`, lange Ortsnamen sowie
  Leer-/Lade-/Fehlerzustand. Zustände kommen aus Fixtures, nie aus dem Netz.
- **Redroid-Abnahme** (kein AVD, kein anderes Image):
  `sudo -n docker compose -f /opt/docker/stacks/redroid/docker-compose.yml up -d`,
  dann `adb connect 127.0.0.1:5555` **in derselben Shell**, `adb install -r
  android/app/build/outputs/apk/debug/app-debug.apk`, Start über
  `am start -n com.fugjoo.fahrplan/.MainActivity`. Aufnahmen nach
  `/tmp/opencode`. Redroid ist kein Gesten- oder Performancetest.
- **CI:** `.github/workflows/android.yml` (JDK 21, SDK 36, drei Wächter, beide
  Testvarianten, Screenshot-Verify, `assembleDebug`, `lintDebug`). Kein
  Deploy-Job; Auslieferung bleibt Handarbeit.

## Arbeitsweise

- Branch ist `main`; CI (`.github/workflows/ci.yml`) hört auf `main` und
  deployt nicht. Deploy ist Handarbeit (`vercel deploy --prod --yes`).
- Commit-Stil: `type(scope): summary`, Deutsch, keine Umlaute im Subject.
  Ein Commit = eine Sache.
- Design-Sheet ist generiert (`tools/design-sheet/`). Quelle ist
  `lib/catalog.json`; `npm run design:check` prüft Dateien, Exporte und
  Screenshots. Nach Token-/Moduländerung PDF im selben Commit neu bauen.
- Wegwerfskripte nach `/tmp/opencode`, nicht ins Repo.
- `contracts/` ist der Vertrag zum nativen Client: `openapi.yaml`
  (aus den Zod-Schemata, Wächter `openapi.test.ts`) und `fixtures/` mit je
  einer echten Antwort. Die Fixtures spielt die E2E-Suite als Mock ein.
  Der frühere Ordner `shared/` (Tokens, Texte, Paritätsdatei) ist entfallen —
  Tokens und Texte stehen wieder an je einer Stelle.

## Wenn du unsicher bist

Lies zuerst das passende ADR, dann den Mapper, dann den Test. EFA-Verhalten ist
oft kontraintuitiv. Lieber eine Fixture mehr aufnehmen als eine Annahme in den
Code schreiben.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
