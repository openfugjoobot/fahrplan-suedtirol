# Android-Abfahrten mit Web-Suchverhalten Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Abfahrten als natürlichen Teil der bestehenden Suche umsetzen: Start allein lädt Abfahrten, Start und Ziel laden Verbindungen, automatisch nach einer echten Haltestellenauswahl.

**Architecture:** Die bestehende Material-/Navigation-3-App bleibt die einzige UI. Departures werden als eigener Ergebnistyp im selben `TimetableViewModel` geführt; der 30-s-Takt läuft nur bei sichtbarer Liste. Der Fahrzeugverlauf ist eine eigene Route mit den für `/api/trip-run` nötigen Parametern.

**Tech Stack:** Kotlin, Compose, Material 3, Navigation 3, Hilt, StateFlow, Coroutines, Kotlin Serialization, Retrofit/OkHttp, JUnit4, Robolectric, Roborazzi; vorhandene Next.js-API und Vertrags-Fixtures.

**Spec:** `docs/superpowers/specs/2026-12-29-android-departures-design.md`

## Global Constraints

- Web-Regel: Start allein = Abfahrten, Start + Ziel = Verbindungen. Kein zusätzlicher Modus und kein zusätzlicher Abfahrten-Knopf.
- Automatische Auslösung nur nach echter Haltestellenauswahl, 650 ms danach. Tippen löst nichts aus.
- Ohne Formular wird beim Start einmalig der Standort gelesen und die Umkreisliste geladen; kein Watch, keine Speicherung, keine Hintergrundortung.
- Umkreisabfahrten werden nach Haltestelle gruppiert, nach Entfernung sortiert und mit 3 Zeilen je Haltestelle angezeigt; eine gewählte Haltestelle zeigt 10 und lädt in 10er-Schritten nach.
- Manuelle Datum-/Zeitwahl und Abfahrt/Ankunft lösen neu aus; der reine Uhren-Tick nicht.
- Ohne manuelle Zeit wird keine Zeit an `/api/departures` geschickt; der Server nimmt „jetzt“. Mit manueller Zeit bleibt das Fenster stehen.
- Adresse, Straße, POI und eigener Standort laden ohne Ziel Umkreisabfahrten über `coord`; fehlt eine gültige Koordinate, bleibt die Suche offen und zeigt einen Hinweis.
- Nur `STOP`-Treffer dürfen eine Abfahrtsanfrage auslösen. Keine erfundene Haltestellen-ID.
- „Pünktlich“ nur bei `Punctuality.Known`; `Unknown` bleibt ohne Echtzeit.
- Countdown aus Client-Uhr gegen `realtime ?? planned`, nur bei bekanntem Status und bis 15 Minuten.
- Auto-Refresh standardmäßig an, 30 s, pausierbar; Polling nur bei sichtbarer Abfahrtsliste, keine überlappenden Anfragen.
- Abfahrtszeile ist antippbar bei vollständigen `stopId`/`tripKey`/`lineStateless` oder vorhandenem `prevStops`/`nextStops`; der Kurzverlauf ist der Web-Fallback ohne zweiten API-Aufruf.
- Navigation 3 bleibt der einzige Back-Stack. Keine `configChanges`, keine Orientierungssperre.
- Keine Live-EFA-/Produktions-Schreibaufrufe in Tests; Debug nutzt Fixtures.
- Keine Web-UI-Änderung, keine Farb-Literale, Texte in `values`, `values-de`, `values-it`.
- Commit-Stil Deutsch ohne Umlaute, ein Commit pro Task. Vor jedem Commit Web-Gates und Android-Gates.

## Review Focus

- **Start ohne Ziel:** Löst genau eine Abfahrtsanfrage aus, nicht zusätzlich eine Verbindungssuche. Test in Task 2.
- **Tippen ohne Auswahl:** Kein Request, keine versehentliche Abfahrt für einen halb getippten Begriff. Test in Task 2.
- **Zeitfenster:** Live-Modus schickt keine Zeit, manueller Modus friert sie ein; 30-s-Poll verschiebt ein manuelles Fenster nicht. Tests in Task 2/3.
- **Polling-Lebenszyklus:** Kein Takt bei verdeckter Liste, beim offenen Verlauf kompakt oder bei deaktiviertem Schalter. Test in Task 3.
- **Verlauf und Wiederherstellung:** Nur vollständige Fahrtdaten öffnen die Route; Prozess-Tod lädt Liste und/oder Verlauf genau einmal. Tests in Task 4.

---

### Task 1: Departure-/TripRun-Vertrag, DTOs, Mapper und Repository

**Files:**
- Modify: `src/efa/__tests__/contractFixtures.test.ts`
- Create: `contracts/fixtures/trip-run.ok.json`
- Modify: `scripts/sync-contract-fixtures.mjs` (nur falls die Dateiliste nicht automatisch greift)
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/model/Departure.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/model/TripRun.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/data/api/dto/DepartureDto.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/data/api/dto/TripRunDto.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/data/api/dto/ConnectionDto.kt` (NoticeDto wiederverwenden)
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/data/api/dto/Mappers.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/data/api/FahrplanApi.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/domain/TimetableRepository.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/data/repository/DefaultTimetableRepository.kt`
- Modify: `android/app/src/debug/java/com/fugjoo/fahrplan/data/repository/FixtureTimetableRepository.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/data/DepartureContractTest.kt`
- Modify: `android/app/src/test/java/com/fugjoo/fahrplan/data/TimetableRepositoryTest.kt`
- Create: `android/app/src/testDebug/java/com/fugjoo/fahrplan/data/FixtureDeparturesTest.kt`

**Interfaces:**
```kotlin
data class Departure(
  val stopName: String?, val stopCoords: String?, val stopId: String?,
  val cancelled: Boolean, val notices: List<Notice>,
  val tripKey: String?, val lineStateless: String?,
  val line: String, val product: String, val mot: String?,
  val destination: String, val planned: String?, val realtime: String?,
  val prevStops: List<TripStop>, val nextStops: List<TripStop>,
  val date: String?, val punctuality: Punctuality,
  val platform: String?, val countdownMin: Int?,
  val distanceMeters: Int?, val walkMinutes: Int?,
)
data class DeparturesResult(val stop: String?, val departures: List<Departure>)
data class TripRun(val destination: String?, val lineName: String?, val stops: List<TripStop>, val path: String?)

sealed interface DepartureTarget {
  data class Stop(val id: String) : DepartureTarget
  data class Coord(val lonLat: String) : DepartureTarget
}
data class DeparturesRequest(val target: DepartureTarget, val date: LocalDate?, val time: LocalTime?, val arrivals: Boolean, val limit: Int = 50, val locale: AppLocale)
data class TripRunRequest(val stopId: String, val tripKey: String, val line: String, val date: LocalDate?, val time: LocalTime?, val locale: AppLocale)

interface TimetableRepository {
  suspend fun findDepartures(request: DeparturesRequest): DeparturesResult
  suspend fun findTripRun(request: TripRunRequest): TripRun
}
```
DTOs map unknown-to-domain. `findDepartures` uses `/api/departures` with either `stop` or `coord`, `limit`, `locale`, optional `date`/`time`, `arrivals=1`. A `Coord` target sends only `coord`; a `Stop` target only `stop`. `findTripRun` uses `/api/trip-run` with `stop`, `tripKey`, `line`, optional `date`/`time`, `locale`.

- [ ] **Step 1: Failing contract test for trip-run fixture add**

In `contractFixtures.test.ts` stub `trip.vinschgau.json` and call `fetchTripRun({ stop, tripKey, line })`; snapshot `contracts/fixtures/trip-run.ok.json`.

Run: `npx vitest run src/efa/__tests__/contractFixtures.test.ts`
Expected: FAIL missing snapshot; then `npx vitest run -u ...` and confirm only the new fixture changed.

- [ ] **Step 2: Failing Kotlin mapping/repository tests**

`DepartureContractTest` reads `departures.ok.json` and `trip-run.ok.json`:
- first departure keeps stop, line, destination, platform, date, unknown/known punctuality, cancelled, notices, prev/next stops;
- `known/0` and `unknown` remain distinct;
- trip-run keeps all stops and path.
`TimetableRepositoryTest` asserts query names, absent date/time in live mode, `arrivals=1`, `stop` XOR `coord` for both targets, and trip-run params only through the public API. No real network.

Run: `(cd android && ./gradlew testDebugUnitTest testReleaseUnitTest --tests '*DepartureContractTest' --tests '*TimetableRepositoryTest')`
Expected: FAIL because types/repository methods are missing.

- [ ] **Step 3: Implement models, DTOs, mappers, API and repositories**

Fixture debug reads `R.raw.departures_ok` and `R.raw.trip_run_ok`. The sync script must copy `trip-run.ok.json` to `trip_run_ok.json`; test resources keep the canonical name. Missing or malformed fields become domain defaults only where the contract allows; no fabricated stop ID.

- [ ] **Step 4: Gates and commit**

Run: `npm run sync:contract-fixtures && npm run sync:contract-fixtures -- --check && npm test && (cd android && ./gradlew testDebugUnitTest testReleaseUnitTest)`
Expected: PASS.

```bash
git add contracts/fixtures/trip-run.ok.json src/efa/__tests__/contractFixtures.test.ts scripts/sync-contract-fixtures.mjs android/app/src
git commit -m "feat(android): abfahrten und fahrzeugverlauf im vertrag"
```

### Task 2: Web-Auslöseregel und Zeitmodus im Suchzustand

**Files:**
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableUiState.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableViewModel.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/search/SearchScreen.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/search/DateTimeControls.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/location/LocationProvider.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/data/location/AndroidLocationProvider.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/di/AppModule.kt`
- Modify: `android/app/src/main/AndroidManifest.xml`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/domain/location/FakeLocationProvider.kt`
- Modify: `android/app/src/test/java/com/fugjoo/fahrplan/feature/timetable/TimetableViewModelTest.kt`
- Modify: `android/app/src/testDebug/java/com/fugjoo/fahrplan/feature/search/SearchScreenTest.kt`

**Interfaces:**
- `SearchFormState` gets `manualDate: Boolean`, `manualTime: Boolean`; values stay displayable.
- `TimetableUiState` gets `departures: DeparturesUiState?`, `departuresAutoRefresh: Boolean`, `departuresUpdatedAt: Long?`, `departuresLoading: Boolean`, `departureRun: TripRunUiState?`, `resultGeneration: Int`.
- ViewModel adds `onStartSelected(stop)`, `onTargetSelected(stop)`, `setDeparturesVisible(visible)`, `refreshDepartures()`, `setDeparturesAutoRefresh(Boolean)`, `openDepartureRun(departure)`, `requestStartupNearby()`, `retry()`.
- `LocationProvider` exposes `suspend fun current(): Coordinates?`; the Android implementation uses one `LocationManager` fix, no Play Services and no watch.
- No public submit button; `SearchScreen` gets an `onTriggerNow` callback only for IME/accessibility fallback if needed.

Behavior:
- `selectStop(START, stop)` with no destination triggers `findDepartures` after 650 ms:
  - `StopKind.STOP` → `DepartureTarget.Stop(stop.id)`;
  - `ADDRESS`/`STREET`/`POI`/`LOCATION` with parsable `coords` → `DepartureTarget.Coord(stop.coords)`;
  - missing coordinates → error hint, no request.
- Cold start without a form requests one location fix and loads the nearby radius list (`DepartureTarget.Coord`) with `limit=60`. No background watch and no storage of the fix.
- `selectStop(DESTINATION, stop)` triggers connections; clears departure state.
- Manual date/time or arrival change schedules a new request only if start is valid; live clock tick updates displayed values but no request.
- A valid response closes the search route via `resultGeneration`; loading/error are visible in the sheet.
- Typing/clearing a field clears its selection and hides a stale departure result when start is no longer valid.

- [ ] **Step 1: Write failing state tests**

Cover: no request while typing; stop start-only exactly one request with `stop`; address/POI/location start-only exactly one request with `coord`; target triggers connections and clears departures; same-stop re-selection triggers again; manual date/time/arrival triggers, clock tick does not; invalid/missing coordinates show a hint and send no request; cold start with a fake fix loads the nearby radius list; permission denial leaves the search usable; valid response increments generation and closes search; process restore reloads one correct mode.

- [ ] **Step 2: RED run**

Run: `(cd android && ./gradlew testDebugUnitTest --tests '*TimetableViewModelTest' --tests '*SearchScreenTest')`
Expected: FAIL for missing behavior/state.

- [ ] **Step 3: Implement trigger, live/manual time and UI removal**

Use one trigger scheduler for selections/manual changes; cancel on field edits. Keep a single error/loading state machine. `DateTimeControls` reports whether the change was date/time or arrival. The UI has no primary submit button; keyboard action and retry remain.

- [ ] **Step 4: Gates and commit**

Run focused tests, then `(cd android && ./gradlew testDebugUnitTest testReleaseUnitTest)` and Web gates.
```bash
git add android/app/src/main android/app/src/test android/app/src/testDebug
git commit -m "feat(android): abfahrten aus der startauswahl"
```

### Task 3: Abfahrtsliste, 30-s-Takt und Zustände

**Files:**
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/departures/DepartureRow.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/departures/DepartureList.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/departures/DepartureHeader.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/departures/DeparturesState.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/departures/DepartureGroups.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/departures/DeparturesShare.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/results/TimetableSheet.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableScreen.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableViewModel.kt`
- Modify: `android/app/src/main/res/values/strings.xml`, `values-de`, `values-it`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/departures/DepartureRulesTest.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/departures/DepartureGroupsTest.kt`
- Create: `android/app/src/testDebug/java/com/fugjoo/fahrplan/feature/departures/DepartureListTest.kt`
- Create: `android/app/src/testDebug/java/com/fugjoo/fahrplan/feature/departures/DeparturePollingTest.kt`

**Interfaces:**
- `DepartureUiState(result: DeparturesResult?, loading, updatedAt, autoRefresh, error, singleStop: Boolean)`.
- `DepartureRow(departure, nowMinute, onClick?)` with one accessible sentence and one touch target.
- `groupNearby(departures, perStop, fallbackName, singleStop)` groups by stop name, sorts groups by distance, and limits rows per group.
- `DepartureList` shows grouped rows or top-aligned loading/empty/error; retry and refresh actions are visible. A group header opens the stop as start when shown in nearby mode.
- Header shows `Abfahrten`/`Ankünfte`, stop name or `In der Nähe`, freshness, auto switch and share for one stop.
- Single stop: initial 10 rows, load more in steps of 10. Nearby: 3 rows per stop, no load more per stop. Shared notices appear once above the list when in single-stop mode; otherwise only notices attached to multiple departures.
- Polling: `setDeparturesVisible(true/false)` starts/stops a coroutine; manual refresh cancels/replaces in-flight; no overlap; 30_000 ms.
- Countdown only when `Known` and within 15 minutes, calculated from injected clock.
- Share uses Android `Intent.ACTION_SEND` with text of the next departures and the Web URL for the stop.

- [ ] **Step 1: Failing rules/UI/polling tests**

Rules: expected vs planned time, unknown not punctual, cancelled, platform filtering, notices, countdown boundaries; group/sort/limit and distance. UI: grouped nearby headers, stop-only load more, one-sentence row, auto switch, share, live regions, empty/error/retry, fontScale/long destination. Polling: 30 s exactly, visible false stops, paused stops, manual refresh, no concurrent request.

- [ ] **Step 2: RED run**

Run: `(cd android && ./gradlew testDebugUnitTest --tests '*DepartureRulesTest' --tests '*DepartureListTest' --tests '*DeparturePollingTest')`
Expected: FAIL.

- [ ] **Step 3: Implement list, header, polling and strings**

Reuse line/punctuality components; do not add raw colors. The map remains the placeholder. The sheet body gets the same `BottomSheetScaffold` semantics; Peek shows at least one row using the existing minimum-height rule.

- [ ] **Step 4: Gates and commit**

Run focused tests, full Android debug/release, `assembleDebug`, `lintDebug`, Web gates.
```bash
git add android/app/src/main android/app/src/test android/app/src/testDebug
git commit -m "feat(android): abfahrtsliste mit aktualisierung"
```

### Task 4: Fahrzeugverlauf, Navigation und Wiederherstellung

**Files:**
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/departures/TripRunScreen.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableViewModel.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableUiState.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableStateStore.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/ui/navigation/Routes.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/ui/navigation/FahrplanNav.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/ui/navigation/PersistentSheetSceneStrategy.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/departures/TripRunRulesTest.kt`
- Create: `android/app/src/testDebug/java/com/fugjoo/fahrplan/feature/departures/TripRunTest.kt`
- Modify: `android/app/src/testDebug/java/com/fugjoo/fahrplan/ui/navigation/FahrplanNavigationTest.kt`
- Modify: `android/app/src/test/java/com/fugjoo/fahrplan/feature/timetable/TimetableStateStoreTest.kt`

**Interfaces:**
```kotlin
@Serializable data class DepartureRunRoute(
  val departureKey: String,
  val stopId: String?, val tripKey: String?, val line: String?,
  val date: String?, val time: String?,
) : NavKey
```
- A departure is clickable when complete trip params exist **or** `prevStops`/`nextStops` are present. The fallback shows the same stop list from the departure response; no second API call.
- Complete params load `/api/trip-run`; failure shows a localized retry. Incomplete params show the fallback snippet immediately.
- Route opens the run in the sheet / expanded detail pane; Back returns to the departure list.
- Compact detail pauses departure polling; expanded side-by-side continues.
- StateStore restores form/mode/departure route params; process death reloads the list and the route's run once each, without duplicate requests. A fallback route is resolved against the reloaded departures by `departureKey`.
- Invalid/unresolvable route pops safely.

- [ ] **Step 1: Failing route/back/restore tests**

Cover: complete params load API and back returns to list; incomplete params show prev/next fallback without API; no clickable action when neither exists; run route params survive process recreation; fallback key resolves after reload; rotation changes scene; compact polling stops and expanded continues; restored run loads once; invalid route pops safely.

- [ ] **Step 2: RED run**

Run: `(cd android && ./gradlew testDebugUnitTest --tests '*TripRunRulesTest' --tests '*TripRunTest' --tests '*FahrplanNavigationTest' --tests '*TimetableStateStoreTest')`
Expected: FAIL.

- [ ] **Step 3: Implement route, screen and restore**

TripRunScreen uses `SanitizedHtmlText` only for notices if needed, otherwise a LazyColumn of `TripStop`. No map, no companion/fare actions. Navigation 3 owns Back; the existing sheet Back handler stays below it.

- [ ] **Step 4: Gates and commit**

Run full Android debug/release, assemble, lint and Web gates.
```bash
git add android/app/src/main android/app/src/test android/app/src/testDebug
git commit -m "feat(android): fahrzeugverlauf aus abfahrten"
```

### Task 5: Screenshotmatrix, Docs und Redroid-Abnahme

**Files:**
- Modify: `android/app/src/testDebug/java/com/fugjoo/fahrplan/screenshot/TimetableScreenshotTest.kt`
- Modify: `android/app/src/testDebug/java/com/fugjoo/fahrplan/screenshot/SearchScreenshotTest.kt`
- Modify: `android/app/src/testDebug/java/com/fugjoo/fahrplan/screenshot/ScreenshotSupport.kt`
- Modify: `docs/testing-android.md`, `README.md`, `CONTRIBUTING.md`, `AGENTS.md`
- Add/update `android/app/src/testDebug/screenshots/*.png` for departures, run, empty/loading/error and variants.

**Interfaces:**
- Reuse the deterministic `ScreenshotSupport` clock and fixture state.
- Add screenshot cases: single-stop and nearby departures at Peek/Full for 400/610/900 × 400/500/1000, grouped headers, dark, font 1.5, de/it/en, long destination, empty/loading/error, complete run and fallback run on compact/expanded.
- Update AGENTS docs with `/api/departures` (stop/coord/arrival), auto-trigger rule, start nearby, grouping, share, 30-s polling and the new route.
- Extend Redroid checklist: Start only → departures; address/POI start → radius; target → connections; arrival toggle; nearby at startup; refresh/pause; share; complete and fallback run → back; rotation; process/restart.

- [ ] **Step 1: Add screenshot cases and RED missing goldens**

Run: `(cd android && ./gradlew testDebugUnitTest --tests '*TimetableScreenshotTest' --tests '*SearchScreenshotTest')`
Expected: FAIL missing new goldens.

- [ ] **Step 2: Record, inspect and verify**

Run `recordScreenshots -Pscreenshot.record`, inspect every changed/new image, then `verifyScreenshots --rerun-tasks`. Ensure existing goldens remain byte-identical except intentional sheet/state changes.

- [ ] **Step 3: Update docs and run Redroid**

Start the existing Redroid stack, install debug APK, run:
- start-only search → departures;
- arrival toggle;
- auto refresh/pause and manual refresh;
- trip run → Back;
- start + target → connections;
- rotation/process recreate.
Capture images under `/tmp/opencode/android-vertical-slice/departures/`; verify no app crash and no production writes. Stop the container afterward.

- [ ] **Step 4: Final gates and commit**

Run:
`npm run typecheck && npm run lint && npm test`
`(cd android && ./gradlew testDebugUnitTest testReleaseUnitTest assembleDebug assembleRelease lintDebug)`
and the documented screenshot verify.
```bash
git add android/app/src/testDebug android/app/src/testDebug/screenshots docs/testing-android.md README.md CONTRIBUTING.md AGENTS.md
git commit -m "test(android): abfahrten in screenshot und redroid"
```

---

## Self-Review

- **Spec coverage:** Web trigger, start-only departures, start+target connections, live/manual time, 30-s polling, trip run, state restore, accessibility, screenshots, Redroid and docs each have a task.
- **Type consistency:** `DeparturesRequest`/`TripRunRequest` are defined before repository consumers; `DepartureRunRoute` carries only params needed by `/api/trip-run`; `Departure` remains the domain type.
- **Explicit follow-ups:** nearby/radius, favorites/history, map, filters and web fallback for incomplete trip data are not part of this plan.
- **No hidden UI duplication:** one search screen, one sheet host, one Navigation 3 stack.
