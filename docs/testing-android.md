# Tests im Android-Prototyp

Der native Prototyp liegt in `android/` (Kotlin, Compose, Hilt, Navigation 3).
Er teilt sich den API-Vertrag mit dem Web (`contracts/`), aber keinen Code.
Diese Seite beschreibt, wie er geprüft wird, welche Screenshot-Goldens
eingecheckt sind und wie die Abnahme auf Redroid läuft.

## Zwei Varianten, ein Vertrag

| Variante | Datenquelle | Zweck |
|---|---|---|
| `debug` | `FixtureTimetableRepository` liest `res/raw/*.json` (bytegleich zu `contracts/fixtures/`) | Demo, Screenshots, UI-Tests — ohne Netz |
| `release` | `DefaultTimetableRepository` über Retrofit gegen `BuildConfig.API_BASE_URL` | echter Client |

Beide liefern dieselben Domain-Typen. **Kein Test spricht mit EFA oder der
Produktion**, und es gibt kein Secret im Android-Modul: die Basis-URL steht als
`buildConfigField` in `app/build.gradle.kts`, nicht in einer `.env`.

## Voraussetzungen

- JDK 21 (`jvmToolchain(21)`; Robolectric braucht für `compileSdk 36`
  mindestens 21, AGP 9 mindestens 17).
- Android SDK mit `platforms;android-36`, `build-tools;36.0.0`,
  `platform-tools`. `android/local.properties` ist nicht eingecheckt.
- Für die Tests kein Emulator: alles läuft als JVM-Test unter Robolectric.
  Ein Gerät braucht nur die Abnahme (siehe unten).

## Kommandos

```bash
npm run check:android-map                     # Komponentenkarte aktuell
npm run gen:android-theme -- --check          # GeneratedColors.kt aktuell
npm run sync:contract-fixtures -- --check     # res/raw == contracts/fixtures

cd android
./gradlew testDebugUnitTest testReleaseUnitTest   # Unit- und Compose-Tests
./gradlew verifyScreenshots                       # Screenshot-Goldens prüfen
./gradlew recordScreenshots -Pscreenshot.record   # Goldens neu schreiben
./gradlew assembleDebug lintDebug                 # APK und Lint

# Einzelfall
./gradlew testDebugUnitTest --tests "*TimetableScreenshotTest.detail900x1000"
```

`testDebugUnitTest` prüft die Goldens **immer** (Standard ist Verify);
`verifyScreenshots` ist nur der benannte Alias dafür. `testReleaseUnitTest`
läuft ohne Screenshots, weil die Screenshot-Tests im Quellsatz `testDebug`
liegen und ihn nicht mitkompilieren; dort laufen Domain- und Netztests.
`recordScreenshots` bricht ohne `-Pscreenshot.record` ab, statt still zu
prüfen.

## Testarten

| Art | Wo | Prüft |
|---|---|---|
| Domain- und Mapper-Tests | `app/src/test` | Pünktlichkeit, Ortsnamen, Vertragsmapping, Fehlerübersetzung |
| ViewModel-/State-Tests | `app/src/test` | Debounce, Abbruch, Blättern, gespeicherter Zustand |
| Compose-Verhalten | `app/src/testDebug` | Semantik, Fokus, Blattstufen, Navigation, Zurück, Prozessneustart |
| Screenshot-Matrix | `app/src/testDebug/.../screenshot` | Darstellung in Größen, Themes, Schriftgrößen und Sprachen |
| Lint/Assemble | Gradle | Android-Lint und baubares Debug-APK |

Screenshots **ersetzen keine** Verhaltenstests: Sie zeigen die Darstellung in
einer festen Größe (Umbruch, Kürzung, Abstände). Ob ein Zustand sichtbar sein
**muss**, prüfen die Compose-Tests — genau dafür gibt es die Peek-Tests für
erste Zeile, Leer-, Lade- und Fehlermeldung.

## Screenshot-Matrix: warum Roborazzi

Ausgangslage: AGP 9.0.1. Das offizielle Compose-Preview-Screenshot-Plugin
(`com.android.compose.screenshot:0.0.1-alpha16`) kompilierte die Quellen, fand
unter dieser AGP-Version aber keine `@Preview`-Funktionen („test task did not
discover any tests“, siehe Task-2-Bericht). Ein AGP-Upgrade nur für Screenshots
ist ausgeschlossen (Plan-Ruling).

Entschieden wurde **Roborazzi 1.84.0**:

- Es rendert die echten Composable-Bildschirme in einem normalen
  Robolectric-JVM-Test (`@GraphicsMode(NATIVE)`, echte Schriftdateien,
  echte Ressourcen) — dieselbe Technik, die die vorhandenen UI-Tests schon
  benutzen.
- Kein AGP-Wechsel, kein zusätzliches Plugin, keine Layoutlib-Kopplung;
  zwei Testabhängigkeiten (`roborazzi`, `roborazzi-compose`).
- Es findet die Tests, weil es JUnit-Tests sind — der Fehlermodus des
  Preview-Plugins kann hier nicht auftreten.
- Paparazzi wurde verworfen: es rendert über Layoutlib und ist enger an die
  AGP-Version gebunden; ein Bruch beim nächsten AGP wäre wahrscheinlicher.

Die Fenstergröße kommt aus `@Config(qualifiers = "de-w610dp-h500dp-xhdpi")`,
nicht aus einem nachgebauten Fenster: Robolectric stellt damit dieselbe Fläche
her wie ein Gerät dieser Breite, inklusive der adaptiven List-Detail-Szene ab
600 dp. `fontScale = 1.5f` kommt aus `@Config`, Theme und Sprache aus dem
Qualifier bzw. aus `FahrplanTheme(darkTheme = …)`.

### Fälle

Zentrale Bildschirme in der vollen Matrix **400/610/900 dp × 400/500/1000 dp**
(3 × 3, `xhdpi`):

| Bildschirm | Golden-Präfix |
|---|---|
| Kaltstart-Suche | `search_cold_<b>x<h>` |
| Ergebnisliste Peek | `results_peek_<b>x<h>` |
| Ergebnisliste Full | `results_full_<b>x<h>` |
| Detail (kompakt im Blatt, ab 600 dp Liste + Detail) | `detail_<b>x<h>` |

Dazu Varianten und weitere Zustände:

- Vorschläge (`search_suggestions_*`), Suche lädt/Fehler (`search_loading_*`,
  `search_error_*`), Ergebnis leer/lädt/Fehler (`results_empty_*`,
  `results_loading_*`, `results_error_*`).
- Dunkelmodus (`*_dark_*`), 1,5-fache Schrift (`*_font150_*`),
  Italienisch (`*_it_*`), Englisch (`*_en_*`).
- Lange Ortsnamen aus der Fixture (`results_peek_long_names_*`): die zwei
  längsten Haltestellennamen der Verbindung als Start und Ziel.

Peek ist 35 % der Fläche, mindestens aber eine Zeile: 180 dp Grundmaß plus
Schriftzuwachs (0,5 × 120 dp bei 1,5-facher Schrift) plus untere
Navigationsleiste, gedeckelt auf die verfügbare Höhe. So bleiben Griff,
Überschrift und die erste Zeile auch im kurzen Fenster über der Systemleiste.
Leer-, Lade- und Fehlermeldung stehen oben im Blatt, nicht mittig in der ganzen
Fläche — sonst lägen sie unter der Peek-Kante; sie sind als Live-Region
anhörbar (Laden/Leer höflich, Fehler bestimmt).

Alle Zustände stammen aus den gebündelten Fixtures; kein Bild braucht Netz.
Ortsnamen bleiben auch in `it`/`en` deutsch — EFA liefert keine englischen
Namen, und eine Übersetzungstabelle gibt es bewusst nicht (ADR 0006).

### Goldens

- Ablage: `android/app/src/testDebug/screenshots/<name>.png` (79 Bilder,
  bewusst eingecheckt).
- Erster Lauf ohne Goldens **scheitert** mit
  „The original file … was not found“ und legt das Ist-Bild unter
  `android/app/build/outputs/roborazzi/<name>_actual.png` ab.
- Ablauf bei Änderungen: `verify` laufen lassen → Ist-Bilder ansehen →
  bewusst `recordScreenshots -Pscreenshot.record` → diff der PNGs prüfen →
  erneut `verifyScreenshots`. Ein geändertes Golden gehört in denselben Commit
  wie die UI-Änderung.
- Die Goldens sind Eingabe des Testtasks: ein geändertes Bild lässt den Lauf
  nicht UP-TO-DATE durchrutschen.

## Redroid-Abnahme (Gerät)

Redroid ist ein Android-14-Container ohne Google Play. Er beweist Start,
Navigation, Rotation und Lesbarkeit auf einem echten Android — **nicht**
Gestenphysik, Performance oder echte GPU-Darstellung.

```bash
sudo -n docker compose -f /opt/docker/stacks/redroid/docker-compose.yml up -d
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
adb start-server && adb connect 127.0.0.1:5555
export ANDROID_SERIAL=127.0.0.1:5555
adb shell getprop sys.boot_completed          # 1

(cd android && ./gradlew assembleDebug)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.fugjoo.fahrplan/.MainActivity

android layout --device 127.0.0.1:5555 --pretty
android input tap --device 127.0.0.1:5555 "text=From"
android input text --device 127.0.0.1:5555 "Bozen" "clz=android.widget.EditText,focused=true"
android input tap --device 127.0.0.1:5555 "desc=Suggestions"
android screen capture --device 127.0.0.1:5555 --output /tmp/opencode/<name>.png
```

`adb connect` muss in derselben Shell wie die folgenden `adb`-Aufrufe laufen
(oder `ANDROID_SERIAL` gesetzt sein). Die Debug-App liest nur Fixtures: im
Logcat taucht keine API-Anfrage auf, und der App-UID fehlen Netzbytes in
`dumpsys netstats`. Aufnahmen bleiben unter `/tmp/opencode`, nie im Repo.

Die Fixture-Haltestellensuche kennt genau einen Treffer
(`stops_ok.json`). Auf dem Gerät sind Start und Ziel deshalb derselbe
„Bahnhof Bozen“; die Ergebnisliste zeigt trotzdem die echte Fixture-Strecke
Bozen–Meran. Die Screenshot-Matrix nutzt dagegen die Zwischenhalte derselben
Fixture als weitere Vorschläge, damit Kürzung und Liste sichtbar werden.

## CI

`.github/workflows/android.yml` läuft bei Änderungen an `android/**`,
`scripts/**`, `contracts/**`, `src/**`, `docs/design/**` (die Wächter lesen
Web-Komponenten, Theme-Tokens und Komponentenkarte), `package.json` und der
Workflow-Datei: JDK 21, Android SDK 36, die drei Repo-Wächter, beide
Testvarianten (Debug inklusive Screenshot-Verify), `assembleDebug` und
`lintDebug`. Der Job hat `permissions: contents: read` und ein
`timeout-minutes`; ein separater Verify-Schritt entfällt, weil
`testDebugUnitTest` bereits prüft. Kein Deploy-Job. Die Web-Gates (`ci.yml`)
bleiben unverändert.
