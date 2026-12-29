# Android-Komponentenmatrix und vertikaler Prototyp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine vollständige, maschinell geprüfte Zuordnung der Web-Komponenten zu nativen Gegenstücken und eine native Android-App mit dem geprüften Fluss Suche → Verbindungen → Details → Zurück erstellen.

**Architecture:** Die native App liegt als eigenes Gradle-Projekt unter `android/` im bestehenden Repository. Jetpack Compose/Material 3 und Navigation 3 besitzen UI und Back Stack; ein `ViewModel` mit `StateFlow` besitzt den Auskunftszustand. Release nutzt die vorhandenen Next.js-APIs über Retrofit/OkHttp, während Debug und Tests deterministisch dieselben Vertrags-Fixtures verwenden. Die Web-UI bleibt in diesem Plan unverändert.

**Tech Stack:** Kotlin, Jetpack Compose, Material 3, Navigation 3, Hilt, Lifecycle ViewModel/StateFlow, Kotlin Coroutines, Kotlin Serialization, Retrofit/OkHttp, DataStore, JUnit4, Robolectric, Compose UI Test, Compose Preview Screenshot Testing; vorhandene Next.js-/TypeScript-API und JSON-Fixtures.

**Spec:** `docs/superpowers/specs/2026-12-29-native-android-design.md`

## Global Constraints

- Vor jedem Commit im Web-/Repo-Anteil: `npm run typecheck`, `npm run lint` und `npm test` sind grün; nach dem Anlegen des Android-Projekts zusätzlich `(cd android && ./gradlew testDebugUnitTest)`.
- Keine produktive Web-UI-Änderung in diesem Plan. Keine Aktualisierung des Web-Design-Sheets, solange sich dessen Tokens/Module nicht ändern.
- Application-ID/Namespace `com.fugjoo.fahrplan` und `minSdk 26` sind vor einer Veröffentlichung erneut zu bestätigen; `compileSdk` mindestens 36.
- Keine EFA-Wire-Typen und keine direkte EFA-Verbindung in Android. Öffentliche API-Antworten folgen `contracts/openapi.yaml`; bei Abweichung gilt der vorhandene Code und der Vertrag wird korrigiert.
- „Pünktlich“ nur bei `Punctuality.Known`; fehlende Echtzeit bleibt `Unknown`.
- Keine Live-EFA- oder produktiven Schreibaufrufe in Unit-, UI-, Screenshot- oder Redroid-Tests.
- Keine Farb-Literale in einzelnen Composables. `src/styles/tokens.css` bleibt die Quelle; native Farben werden generiert.
- Ortsnamen kommen aus der API; keine Übersetzungstabelle. Locales sind `de`, `it`, `en`, Rückfall Englisch; Fahrplanzeitzone ist `Europe/Rome`.
- Navigation 3 besitzt den Back Stack. Keine eigene Activity-Dispatcher-Implementierung, kein `android:configChanges`, kein `android:screenOrientation` und keine deaktivierte Activity-Recreation.
- Keine neuen AVDs und keine neue Docker-Anlage. Der Gerätefluss nutzt den vorhandenen Redroid-Stack; Redroid hat kein Google Play und braucht es für diesen Prototyp nicht.
- Keine Store-Veröffentlichung, kein Deployment, keine Secret-Dateien und kein `google-services.json` in diesem Paket.
- Commit-Stil: `type(scope): summary`, Deutsch, ohne Umlaute im Subject; ein Commit je abgeschlossener Task.

## Review Focus

- **Schnell getippte oder gelöschte Haltestellenbegriffe:** Nur die aktuelle Anfrage darf Treffer schreiben; unter drei Zeichen erscheint keine Vorschlagsliste. Test: `TimetableViewModelTest.staleSuggestionsCannotOverwriteCurrentQuery` in Task 4.
- **Unbekannte Echtzeit und Fußweg-Etappen:** Kein falsches „pünktlich“, kein Fußweg als Umstieg. Tests: `ContractMappingTest` in Task 3 und `ConnectionRulesTest` in Task 6.
- **Mitternacht und Gerätezeitzone:** Die Suche verwendet `Europe/Rome` und korrekte EFA-Datums-/Zeitformate auch bei anderen Gerätezeitzonen. Tests: `SearchRequestTest` in Task 4 und `ConnectionRulesTest` in Task 6.
- **Zurück und Wiederherstellung:** Detail → Liste, Suche → vorige Seite, Expanded → Peek; veraltete Auswahl nach einem Refetch wird verworfen. Tests: `FahrplanNavigationTest` und `TimetableStateStoreTest` in Task 7.
- **Lange Ortsnamen, drei Locales und Font Scale 1,5:** Kein abgeschnittener Primärinhalt oder nicht erreichbarer Button. Tests: UI-Fälle in Task 5/6 und Screenshotmatrix in Task 8.

---

### Task 1: Vollständige Komponentenmatrix mit Abdeckungswächter

**Files:**
- Create: `docs/design/android-component-map.json`
- Create: `docs/design/android-component-map.md`
- Create: `scripts/check-android-component-map.mjs`
- Create: `scripts/render-android-component-map.mjs`
- Create: `scripts/__tests__/check-android-component-map.test.mjs`
- Modify: `package.json`
- Modify: `docs/design/README.md`

**Interfaces:**
- Produces JSON `components[]` mit `file`, `module`, `category`, `compose`, `webDecision`, `phase`, `states`, `behavior`, `accessibility`, `tests`.
- `category`: `standard | branded | domain | platform | not-applicable`.
- `webDecision`: `keep | align-mobile | redesign-shared | not-applicable`.
- `phase`: `vertical-slice | search | map | companion | later | not-applicable`.
- `validateAndroidComponentMap(root: string): string[]` liefert alle Verstöße; leer bedeutet gültig.
- Produces npm scripts `render:android-map` und `check:android-map`.

- [ ] **Step 1: Failing test für fehlende, doppelte und veraltete Einträge schreiben**

`check-android-component-map.test.mjs` baut temporäre Projektwurzeln unter `/tmp/opencode`. Erwartungen: eine Produktions-TSX ohne Matrixeintrag ergibt `missing:<datei>`; ein Eintrag ohne Datei ergibt `stale:<datei>`; doppelte Dateien und ungültige Enum-Werte sind Fehler. Tests umfassen ausdrücklich Landing-/PWA-Dateien als `not-applicable`, nicht als fehlende native Komponente.

- [ ] **Step 2: Test laufen lassen und Modulfehler sehen**

Run: `node --test scripts/__tests__/check-android-component-map.test.mjs`
Expected: FAIL, weil `check-android-component-map.mjs` noch nicht existiert.

- [ ] **Step 3: Validator, Renderer und vollständige Matrix implementieren**

Der Validator sammelt alle `src/components/**/*.tsx` außer `__tests__` und prüft JSON wie Markdown. Der Renderer erzeugt die Markdown-Tabelle ausschließlich aus JSON. Jede reale Datei wird gelesen und mit Verwendungsort, Zuständen und nativem Gegenstück erfasst; `catalog.json` dient als Querverweis, nicht als vollständige Quelle.

- [ ] **Step 4: Matrix und Tests verifizieren**

Run: `npm run render:android-map && npm run check:android-map && node --test scripts/__tests__/check-android-component-map.test.mjs`
Expected: alle Produktionsdateien genau einmal erfasst, kein Diff nach dem Rendern, Node-Tests PASS.

- [ ] **Step 5: Repo-Gates und Commit**

Run: `npm run typecheck && npm run lint && npm test`
Expected: PASS.

```bash
git add docs/design/android-component-map.json docs/design/android-component-map.md docs/design/README.md scripts/check-android-component-map.mjs scripts/render-android-component-map.mjs scripts/__tests__/check-android-component-map.test.mjs package.json
git commit -m "docs(android): komponentenmatrix mit abdeckung"
```

### Task 2: Android-Projekt, Theme-Generator und Testfundament

**Files:**
- Create via template: `android/settings.gradle.kts`, `android/build.gradle.kts`, `android/gradle.properties`, `android/gradle/libs.versions.toml`, `android/gradlew`
- Create/Modify: `android/app/build.gradle.kts`, `android/app/src/main/AndroidManifest.xml`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/FahrplanApplication.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/theme/Theme.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/theme/GeneratedColors.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/theme/Type.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/ui/theme/ThemeTest.kt`
- Create: `scripts/generate-android-theme.mjs`, `scripts/__tests__/generate-android-theme.test.mjs`
- Create: `android/app/src/main/res/font/archivo_regular.ttf`, `archivo_medium.ttf`, `archivo_semibold.ttf`, `archivo_bold.ttf`, `bricolage_semibold.ttf`, `bricolage_bold.ttf`, `OFL-Archivo.txt`, `OFL-Bricolage.txt` aus den vorhandenen Assets
- Modify: `package.json`, `.gitignore`

**Interfaces:**
- `renderGeneratedColors(tokensCss: string): string` ist deterministisch.
- `@Composable fun FahrplanTheme(darkTheme: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit)`; kein Dynamic-Color-Parameter.
- Produces npm script `gen:android-theme`; `--check` meldet nicht aktuelle Ausgabe ohne Schreiben.

- [ ] **Step 1: Vorhandenen Stand und Template prüfen**

Run: `test ! -e android && android create --list && android info sdk`
Expected: `android/` fehlt, Template `empty-activity` ist verfügbar. Fehlt die Plattform: `android sdk install platforms/android-36`; kein AVD erstellen.

- [ ] **Step 2: Template erzeugen und Ausgangsbuild beweisen**

Run:

```bash
android create empty-activity --name="fahrplan·südtirol" --application-id=com.fugjoo.fahrplan --namespace=com.fugjoo.fahrplan --min-sdk=26 --output=android
cd android && ./gradlew testDebugUnitTest
```

Expected: Projekt und Wrapper entstehen, Ausgangstests/build PASS. Danach Hilt, Retrofit/OkHttp, Serialization, Navigation 3, DataStore, Robolectric und Compose-Testkataloge in stabilen kompatiblen Versionen ergänzen; keine Alpha nur für Screenshots erzwingen.

- [ ] **Step 3: Failing Theme-Tests schreiben**

`generate-android-theme.test.mjs` erwartet aus `--brand: #0D7AAC` exakt `val Brand = Color(0xFF0D7AAC)` und einen Fehler bei fehlenden Pflicht-Tokens in einem Theme. `ThemeTest.kt` erwartet `LightFahrplanColors.primary == GeneratedColors.Brand`, Dark Theme mit dunkler Fläche und identischer Markenquelle.

Run: `node --test scripts/__tests__/generate-android-theme.test.mjs && (cd android && ./gradlew testDebugUnitTest)`
Expected: FAIL wegen fehlendem Generator/Theme.

- [ ] **Step 4: Theme und Assets implementieren**

Generator liest beide Web-Themes und schreibt nur `GeneratedColors.kt`. Die vorhandenen WOFF2-Schriften werden einmalig mit einem lokalen Werkzeug in `/tmp/opencode` nach TTF gewandelt und mit ihren OFL-Dateien unter `res/font/` abgelegt; kein Konverter wird Produktionsabhängigkeit. `Type.kt` bildet Archivo/Bricolage auf Material-Typorollen ab. Manifest bleibt edge-to-edge-/recreation-freundlich.

- [ ] **Step 5: Alle Gates und Commit**

Run: `npm run gen:android-theme -- --check && (cd android && ./gradlew testDebugUnitTest) && npm run typecheck && npm run lint && npm test`
Expected: PASS.

```bash
git add android scripts/generate-android-theme.mjs scripts/__tests__/generate-android-theme.test.mjs package.json .gitignore
git commit -m "feat(android): compose projekt und markentheme"
```

### Task 3: Vertrags-Fixtures, Kotlin-Modelle und Repository

**Files:**
- Modify: `src/efa/__tests__/contractFixtures.test.ts`
- Create generated: `contracts/fixtures/stops.ok.json`
- Create: `scripts/sync-contract-fixtures.mjs`, `scripts/__tests__/sync-contract-fixtures.test.mjs`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/model/AppLocale.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/model/Stop.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/model/Punctuality.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/model/Connection.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/model/SearchRequest.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/TimetableRepository.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/data/api/FahrplanApi.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/data/api/dto/StopDto.kt`, `PunctualityDto.kt`, `ConnectionDto.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/data/api/dto/Mappers.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/data/repository/DefaultTimetableRepository.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/di/NetworkModule.kt`
- Create: `android/app/src/debug/java/com/fugjoo/fahrplan/data/repository/FixtureTimetableRepository.kt`
- Create: `android/app/src/debug/java/com/fugjoo/fahrplan/di/FixtureRepositoryModule.kt`
- Create: `android/app/src/release/java/com/fugjoo/fahrplan/di/NetworkRepositoryModule.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/data/ContractMappingTest.kt`, `TimetableRepositoryTest.kt`
- Modify: `android/app/build.gradle.kts`, `package.json`

**Interfaces:**

```kotlin
interface TimetableRepository {
    suspend fun findStops(query: String, locale: AppLocale): List<Stop>
    suspend fun searchConnections(request: SearchRequest): ConnectionsResult
}

sealed interface Punctuality {
    data class Known(val delayMin: Int) : Punctuality
    data object Unknown : Punctuality
}
```

`FahrplanApi` deklariert `GET api/stops?q&locale` und `GET api/connections?from&to&date&time&arr&locale`; Datumsformat `yyyyMMdd`, Zeit `HHmm`.

```kotlin
data class SearchRequest(
    val from: Stop,
    val to: Stop,
    val date: LocalDate,
    val time: LocalTime,
    val arrival: Boolean = false,
)
```

`DefaultTimetableRepository` mappt DTOs auf Domain-Typen. `FixtureTimetableRepository` bietet dieselbe Schnittstelle aus gebündelten Dateien und simuliert keine Netzlatenz in Tests. `AppLocale.apiValue` liefert ausschließlich `de`, `it` oder `en`. Produces npm script `sync:contract-fixtures`; `--check` prüft ohne Schreiben.

- [ ] **Step 1: Fehlende Stop-Vertrags-Fixture als Test beweisen**

In `contractFixtures.test.ts` `fetchStops("Bahnhof", "de")` mit `stopfinder.ok.json` stubben und `{ stops }` nach `contracts/fixtures/stops.ok.json` snapshotten.

Run: `npx vitest run src/efa/__tests__/contractFixtures.test.ts`
Expected: FAIL wegen fehlendem Snapshot. Danach bewusst `npx vitest run -u src/efa/__tests__/contractFixtures.test.ts`; nur `stops.ok.json` darf neu sein.

- [ ] **Step 2: Sync-Test und Kotlin-Contract-Tests schreiben**

Der Sync-Test verlangt bytegleiche Kopien nach `android/app/src/test/resources/contracts/` und `android/app/src/debug/res/raw/`. Kotlin-Tests lesen `connections.ok.json` und `stops.ok.json`: unbekannte Felder werden ignoriert, `known/0` und `unknown` bleiben verschieden, Stop-`kind` und `fullName` bleiben erhalten. Repository-Test mit MockWebServer prüft Query, Locale und Fehlerbody ohne echtes Netz.

Run: `node --test scripts/__tests__/sync-contract-fixtures.test.mjs && (cd android && ./gradlew testDebugUnitTest)`
Expected: FAIL, weil Sync, Modelle und Repository fehlen.

- [ ] **Step 3: Sync, DTOs, Mapper und Varianten implementieren**

`Json { ignoreUnknownKeys = true; explicitNulls = false }`. Ein `known` ohne numerisches `delayMin` wird nie als pünktlich interpretiert. `NetworkModule` erzeugt Retrofit mit `BuildConfig.API_BASE_URL`; Debug bindet Fixture-Repository, Release das Netz-Repository. Sync-Script erhält `--check`.

- [ ] **Step 4: Verifizieren und Commit**

Run: `npm run sync:contract-fixtures && npm run sync:contract-fixtures -- --check && npm test && (cd android && ./gradlew testDebugUnitTest testReleaseUnitTest)`
Expected: PASS; keine Netzwerkadresse in den Test-Requests außer MockWebServer.

```bash
git add src/efa/__tests__/contractFixtures.test.ts contracts/fixtures/stops.ok.json scripts/sync-contract-fixtures.mjs scripts/__tests__/sync-contract-fixtures.test.mjs android package.json
git commit -m "feat(android): api vertrag und fixture repository"
```

### Task 4: Suchzustand, Debounce und Request-Regeln

**Files:**
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableUiState.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableViewModel.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/time/FahrplanClock.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/timetable/TimetableViewModelTest.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/domain/model/SearchRequestTest.kt`

**Interfaces:**

```kotlin
enum class StopField { START, DESTINATION }
enum class SheetSnap { PEEK, FULL }

data class SearchFormState(
    val from: Stop? = null,
    val to: Stop? = null,
    val date: LocalDate,
    val time: LocalTime,
    val arrival: Boolean = false,
)

data class TimetableUiState(
    val form: SearchFormState,
    val activeField: StopField? = null,
    val draftQuery: String = "",
    val suggestions: List<Stop> = emptyList(),
    val stopLoading: Boolean = false,
    val connectionLoading: Boolean = false,
    val result: ConnectionsResult? = null,
    val selectedConnection: Int? = null,
    val sheetSnap: SheetSnap = SheetSnap.PEEK,
    val errorMessage: String? = null,
)

interface FahrplanClock { fun now(): ZonedDateTime }
```

`TimetableViewModel` exponiert `val uiState: StateFlow<TimetableUiState>` sowie `updateQuery(field, value)`, `selectStop(field, stop)`, `updateDateTime(date, time, arrival)`, `search()`, `selectConnection(index)`, `closeDetail()` und `setSheetSnap(snap)`. Ein System-Clock verwendet ausschließlich `ZoneId.of("Europe/Rome")`.

- [ ] **Step 1: Failing ViewModel- und Request-Tests schreiben**

Tests: unter drei Zeichen kein Request; genau 300 ms Debounce; `flatMapLatest`/Abbruch verhindert alte Treffer; alte Treffer nur beim selben Query als Placeholder; Ändern eines Feldes löscht dessen Auswahl; Suche ohne Start/Ziel bleibt ohne Request; Start/Ziel verwenden `stop.id`; erfolgreiche Suche setzt Peek; Fehler zeigen Server- oder lokalisierte Rückfallmeldung; neue Suche löscht alte Auswahl. `SearchRequestTest` prüft `2026-12-29 09:05` → `20261229/0905` auch mit Gerätezone UTC und Rollover an Mitternacht.

- [ ] **Step 2: Tests bis zum beweisbaren Fehler laufen**

Run: `(cd android && ./gradlew testDebugUnitTest --tests '*TimetableViewModelTest' --tests '*SearchRequestTest')`
Expected: FAIL wegen fehlender Klassen/Regeln.

- [ ] **Step 3: Minimalen StateFlow-Ablauf implementieren**

Keine UI- und Navigationsabhängigkeit im ViewModel. Repository-Aufrufe laufen in `viewModelScope`; Debounce/Cancellation und State-Schreibzugriffe folgen dem aktuellen Query. `search()` sperrt parallele identische Submits, verwirft veraltete Ergebnisse und setzt Fehler atomar mit dem Ladezustand zurück.

- [ ] **Step 4: Tests und Commit**

Run: `(cd android && ./gradlew testDebugUnitTest)`
Expected: PASS.

```bash
git add android/app/src/main/java/com/fugjoo/fahrplan/feature android/app/src/main/java/com/fugjoo/fahrplan/domain android/app/src/test/java/com/fugjoo/fahrplan
git commit -m "feat(android): suchzustand mit debounce"
```

### Task 5: Native Kopfzeile und geöffnete/kompakte Suche

**Files:**
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/components/FahrplanTopBar.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/components/RouteSummaryCard.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/search/SearchScreen.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/search/StopSearchField.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/search/DateTimeControls.kt`
- Create: `android/app/src/main/res/values/strings.xml`, `values-de/strings.xml`, `values-it/strings.xml`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/search/SearchScreenTest.kt`
- Create: `android/app/src/main/res/drawable/brand_logo.png` aus `public/icon-any-192.png`

**Interfaces:**
- `@Composable fun FahrplanTopBar()` zeigt nur implementierte Aktionen; im Prototyp Logo und Titel.
- `@Composable fun RouteSummaryCard(from: Stop, to: Stop, onOpenSearch: () -> Unit)` ist eine einzige semantische Schaltfläche mit Start, Ziel und Chevron.
- `@Composable fun SearchScreen(state: TimetableUiState, onQueryChange, onStopSelected, onDateTimeChange, onSubmit, onBack)` bleibt stateless.
- `@Composable fun StopSearchField(...)` besitzt Label, Eingabe, Fehler-/Lade-Semantik und eine LazyColumn für Vorschläge; Fokus allein öffnet keine leere Liste.

- [ ] **Step 1: Failing Compose-Behavior-Tests schreiben**

Tests mit Robolectric und semantischen Matchern: Start ohne Route zeigt geöffnete Suche; Fokus ohne Text zeigt keine Vorschläge; zwei Zeichen ebenso; Treffer wählen befüllt das richtige Feld; Submit nur mit Start und Ziel aktiv; RouteSummary öffnet Suche mit vorhandenen Werten; Datum/Zeit verwenden Material-Picker; IME schiebt bzw. scrollt die Suchaktion sichtbar; Back-Semantik bleibt verfügbar. Langer italienischer Ortsname und Font Scale 1,5 dürfen Submit nicht abschneiden.

- [ ] **Step 2: Tests laufen lassen**

Run: `(cd android && ./gradlew testDebugUnitTest --tests '*SearchScreenTest')`
Expected: FAIL wegen fehlender Composables/Ressourcen.

- [ ] **Step 3: Native Suche implementieren**

`TopAppBar`, `OutlinedTextField`, `Button`, `DatePickerDialog` und `TimePickerDialog` mit dem Markentheme verwenden. Alle interaktiven Ziele mindestens 48 dp. Keine funktionslosen Meldungs-/Einstellungs-Icons. Die Basis-Strings sind Englisch, `values-de` und `values-it` enthalten vollständige Übersetzungen; Ortsnamen selbst bleiben API-Werte.

- [ ] **Step 4: Verhalten und Locales prüfen**

Run: `(cd android && ./gradlew testDebugUnitTest) && npm run lint && npm test`
Expected: PASS.

```bash
git add android/app/src/main android/app/src/test
git commit -m "feat(android): native fahrplansuche"
```

### Task 6: Verbindungsliste im persistenten Bottom Sheet

**Files:**
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/domain/rule/ConnectionRules.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/components/LineBadge.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/components/PunctualityLabel.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/results/ConnectionRow.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/results/ConnectionList.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/results/TimetableSheet.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableScreen.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/domain/rule/ConnectionRulesTest.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/results/ConnectionRowTest.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/results/TimetableSheetTest.kt`

**Interfaces:**
- `fun countInterchanges(legs: List<Leg>): Int`; `modeType 99/100` ist Fußweg.
- `fun timeDisplay(planned: String?, realtime: String?, punctuality: Punctuality): TimeDisplay` trennt Hauptzeit, Planzeit und Hinweis, ohne `Unknown` als pünktlich auszugeben.
- `@Composable fun ConnectionRow(connection: Connection, selected: Boolean, onClick: () -> Unit)`; die gesamte Zeile ist ein Klickziel.
- `@Composable fun TimetableSheet(state: TimetableUiState, onSelect: (Int) -> Unit, onSnap: (SheetSnap) -> Unit)` nutzt `BottomSheetScaffold`, `skipHiddenState = true`, Peek 35 % der verfügbaren Höhe und Full unter der TopBar/Routenkarte.

- [ ] **Step 1: Failing Fach- und UI-Tests schreiben**

`ConnectionRulesTest`: Fußweg → Bus ist direkt, Bus → Fußweg → Bahn ein Umstieg; `Unknown` erzeugt nie „pünktlich“, Known(0) schon; negative und Mitternachts-Deltas bleiben korrekt. UI-Tests: Zeiten/Dauer/Linien sind sichtbar, die ganze Row reagiert, TalkBack hört Abfahrt/Ankunft statt nackter Zahlen, lange Linienkette bleibt horizontal erreichbar. Sheet-Tests: kein Hidden, Peek/Full und Auswahlzustand.

- [ ] **Step 2: Tests bis FAIL laufen**

Run: `(cd android && ./gradlew testDebugUnitTest --tests '*ConnectionRulesTest' --tests '*ConnectionRowTest' --tests '*TimetableSheetTest')`
Expected: FAIL wegen fehlender Implementierung.

- [ ] **Step 3: Fachregeln und Material-Sheet implementieren**

`LineBadge` als eigene `Surface`-Komposition mit den generierten Linienfarben. `ConnectionList` als `LazyColumn`; Linienkette als horizontal erreichbare Row ohne abgeschnittenen Anfang. Die Kartenfläche des Prototyps ist ein neutraler, nicht interaktiver Platzhalter ohne erfundene Live-Daten. Es gibt keine Früher/Später-Aktionen, bevor deren Paket beginnt.

- [ ] **Step 4: Verifizieren und Commit**

Run: `(cd android && ./gradlew testDebugUnitTest assembleDebug)`
Expected: PASS und Debug-APK mit Fixture-Fluss.

```bash
git add android/app/src/main android/app/src/test
git commit -m "feat(android): verbindungen im bottom sheet"
```

### Task 7: Verbindungsdetails, adaptive Navigation und Wiederherstellung

**Files:**
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/detail/ConnectionDetail.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/components/SanitizedHtmlText.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/navigation/Routes.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/navigation/FahrplanNav.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/ui/navigation/PersistentSheetSceneStrategy.kt`
- Create: `android/app/src/main/java/com/fugjoo/fahrplan/feature/timetable/TimetableStateStore.kt`
- Modify: `android/app/src/main/java/com/fugjoo/fahrplan/MainActivity.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/detail/ConnectionDetailTest.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/ui/components/SanitizedHtmlTextTest.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/ui/navigation/FahrplanNavigationTest.kt`
- Create: `android/app/src/test/java/com/fugjoo/fahrplan/feature/timetable/TimetableStateStoreTest.kt`

**Interfaces:**

```kotlin
@Serializable data object TimetableRoute : NavKey
@Serializable data object SearchRoute : NavKey
@Serializable data class ConnectionDetailRoute(val index: Int) : NavKey
```

`FahrplanNav(viewModel: TimetableViewModel)` verwendet `rememberNavBackStack` und `NavDisplay`. `PersistentSheetSceneStrategy` zeigt auf kompakten Breiten Liste/Detail im bestehenden Scaffold; auf erweiterten Breiten wird Navigation-3-`ListDetailSceneStrategy` verwendet. `TimetableStateStore` speichert Form, Draft, Auswahl und Sheet-Stufe als JSON in `SavedStateHandle`, nicht die komplette Netz-Antwort.

- [ ] **Step 1: Failing Detail-, Back- und Restore-Tests schreiben**

Detailtest zeigt Etappen, Zwischenhalte, Steige, Meldungen und Ausfall ohne Tarif-/Begleiter-Knöpfe. `SanitizedHtmlTextTest` akzeptiert nur die bereits serverseitig erlaubten Absatz-, Listen-, Umbruch- und Link-Elemente, zeigt Scripts nie als aktiven Inhalt und öffnet externe Links über einen Android-Browser statt eine eingebettete WebView. Navigationstest: Cold Start ohne Route = `TimetableRoute, SearchRoute`; erfolgreiche Suche = Timetable mit Peek; Detail öffnen = Detail-Route; Zurück = Liste; Expanded + Zurück = Peek; Such-Zurück verwirft keinen bereits gespeicherten Formularstand. Restore-Test mit `StateRestorationTester`/SavedStateHandle: Eingaben und Stufe bleiben; nach Refetch mit weniger Ergebnissen wird ein ungültiger Index entfernt.

- [ ] **Step 2: Tests laufen lassen**

Run: `(cd android && ./gradlew testDebugUnitTest --tests '*ConnectionDetailTest' --tests '*FahrplanNavigationTest' --tests '*TimetableStateStoreTest')`
Expected: FAIL wegen fehlender Navigation/Detailspeicherung.

- [ ] **Step 3: Navigation, Scene und Details implementieren**

Navigation 3 besitzt Back und predictive Übergänge. Keine parallele manuelle Dispatcher-Kette. `MainActivity` bleibt eine normale `ComponentActivity`, setzt edge-to-edge und das Theme. `SanitizedHtmlText` wandelt ausschließlich die erlaubten Elemente in `AnnotatedString`/Link-Aktionen um; es gibt keine HTML-WebView. Auf expanded Widths keine Detail-Rückpfeile innerhalb der List-Detail-Szene; auf compact führt der Zurück-Pfeil zur Liste. Keine Aktivitäts-/Orientierungssperren.

- [ ] **Step 4: Alle nativen Tests und Commit**

Run: `(cd android && ./gradlew testDebugUnitTest testReleaseUnitTest assembleDebug)`
Expected: PASS.

```bash
git add android/app/src
git commit -m "feat(android): details und adaptive navigation"
```

### Task 8: Screenshotmatrix, CI und Redroid-Abnahme

**Files:**
- Create: `android/app/src/screenshotTest/kotlin/com/fugjoo/fahrplan/TimetableScreenshotTest.kt` (oder der von der tatsächlichen AGP-Test-Suite verlangte Source Set)
- Create: `android/app/src/screenshotTest/kotlin/com/fugjoo/fahrplan/SearchScreenshotTest.kt`
- Create: `docs/testing-android.md`
- Create: `.github/workflows/android.yml`
- Modify: `README.md`, `CONTRIBUTING.md`, `AGENTS.md`
- Create generated screenshots under `/tmp/opencode/android-vertical-slice/`; keine generierten Screenshots ins Repo außer den bewusst abgenommenen Screenshot-Goldens

**Interfaces:**
- Produces dokumentierte Kommandos `npm run check:android-map`, `npm run gen:android-theme -- --check`, `npm run sync:contract-fixtures -- --check`, `(cd android && ./gradlew testDebugUnitTest testReleaseUnitTest)` und den tatsächlich erzeugten Screenshot-Verify-Task.
- CI `android.yml` läuft bei `android/**`, Matrix-/Generator-/Contract-Dateien und PRs; kein Deploy-Job.

- [ ] **Step 1: Screenshot-Setup anhand der erzeugten AGP-Version wählen**

AGP ≥ 9.5.0-alpha03: native Test-Suite nach offizieller Anleitung; darunter das Legacy-Plugin als deprecated kennzeichnen. Kein AGP-Upgrade nur für diesen Test. Ein initialer Verify-Lauf muss fehlende Goldens melden, bevor Baselines erzeugt werden.

- [ ] **Step 2: Screenshotfälle implementieren und visuell prüfen**

Screens: Cold-Start-Suche, Vorschläge, kompakte Route + Ergebnisliste Peek/Full, Detail, Empty/Loading/Error. Breiten/Höhen 400/610/900 dp × 400/500/1000 dp für zentrale Screens; zusätzlich Light/Dark, Font Scale 1,5 und `de/it/en` mit langen Ortsnamen. Erst nach Sichtung der Ausgaben Baselines erzeugen, danach Verify PASS. Verhalten wird weiterhin durch Behavior-Tests geprüft, nicht durch Screenshots ersetzt.

- [ ] **Step 3: CI und Dokumentation einrichten**

CI installiert JDK/Android SDK kompatibel zum Template und führt alle drei Repo-Wächter, beide Native-Testvarianten und Screenshot-Verify aus. Dokumentiere SDK-Prerequisite, Debug=Fixtures, Release=API, kein Secret und die Redroid-Kommandos. `AGENTS.md` ergänzt die Schicht `android/` und seine Gates; keine Web-Regel wird abgeschwächt.

- [ ] **Step 4: Redroid-Preflight ohne Neuinstallation**

Run:

```bash
sudo -n docker compose -f /opt/docker/stacks/redroid/docker-compose.yml up -d
ANDROID_HOME="$(android info sdk | awk '{print $2}')"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
adb start-server >/dev/null 2>&1
adb connect 127.0.0.1:5555 >/dev/null 2>&1
export ANDROID_SERIAL=127.0.0.1:5555
adb shell getprop sys.boot_completed
```

Expected: `1`. Fehlt Compose-Datei oder Container, als Setup-Befund melden; keinen AVD und kein alternatives Android-Image erzeugen.

- [ ] **Step 5: Fixture-APK installieren und Journey ausführen**

Run:

```bash
(cd android && ./gradlew assembleDebug)
ANDROID_HOME="$(android info sdk | awk '{print $2}')"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
adb start-server >/dev/null 2>&1
adb connect 127.0.0.1:5555 >/dev/null 2>&1
export ANDROID_SERIAL=127.0.0.1:5555
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.fugjoo.fahrplan/.MainActivity
```

Mit `android layout`, semantisch identifizierten Eingaben und `android screen capture` ausführen: Cold Start → Start/Ziel eingeben → Vorschlag wählen → Suche → Peek/Full → erste Verbindung → Detail → Back → Liste → Rotation bzw. Resize → erneuter Flow. Screenshots nach `/tmp/opencode/android-vertical-slice/` und jede Aufnahme visuell lesen. Erwartung: kein Crash, keine EFA-Anfrage, alle Texte und Aktionen erreichbar.

- [ ] **Step 6: Gesamtgates und Commit**

Run: `npm run check:android-map && npm run gen:android-theme -- --check && npm run sync:contract-fixtures -- --check && npm run typecheck && npm run lint && npm test && (cd android && ./gradlew testDebugUnitTest testReleaseUnitTest assembleDebug)` plus den in Step 1 ermittelten Screenshot-Verify-Task.
Expected: PASS. Kein Deploy. Dem Nutzer Screenshots und Redroid-Fluss zur ausdrücklichen Prototyp-Freigabe zeigen, bevor ein Folgeplan für Vollportierung oder Web-Angleichung beginnt.

```bash
git add android docs/testing-android.md .github/workflows/android.yml README.md CONTRIBUTING.md AGENTS.md
git commit -m "test(android): screenshotmatrix und redroid abnahme"
```
