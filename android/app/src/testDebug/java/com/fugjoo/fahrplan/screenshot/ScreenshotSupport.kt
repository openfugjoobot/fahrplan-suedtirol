package com.fugjoo.fahrplan.screenshot

import android.content.Context
import android.os.Looper
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.test.core.app.ApplicationProvider
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.data.api.dto.ConnectionsResultDto
import com.fugjoo.fahrplan.data.api.dto.StopsDto
import com.fugjoo.fahrplan.data.api.dto.fahrplanJson
import com.fugjoo.fahrplan.data.api.dto.toDomain
import com.fugjoo.fahrplan.domain.TimetableException
import com.fugjoo.fahrplan.domain.TimetableRepository
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.domain.time.FahrplanClock
import com.fugjoo.fahrplan.feature.search.SearchScreen
import com.fugjoo.fahrplan.feature.timetable.SearchFormState
import com.fugjoo.fahrplan.feature.timetable.SheetSnap
import com.fugjoo.fahrplan.feature.timetable.StopField
import com.fugjoo.fahrplan.feature.timetable.TimetableError
import com.fugjoo.fahrplan.feature.timetable.TimetableErrorKind
import com.fugjoo.fahrplan.feature.timetable.TimetableScreen
import com.fugjoo.fahrplan.feature.timetable.TimetableUiState
import com.fugjoo.fahrplan.feature.timetable.TimetableViewModel
import com.fugjoo.fahrplan.ui.navigation.ConnectionDetailRoute
import com.fugjoo.fahrplan.ui.navigation.FahrplanNav
import com.fugjoo.fahrplan.ui.navigation.SearchRoute
import com.fugjoo.fahrplan.ui.navigation.TimetableRoute
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime
import kotlinx.coroutines.awaitCancellation
import org.junit.Rule
import org.robolectric.Shadows.shadowOf

/**
 * Die gemeinsame Basis der Screenshot-Matrix.
 *
 * Warum Roborazzi und nicht das Compose-Preview-Plugin: das Preview-Plugin
 * (`com.android.compose.screenshot`) findet unter AGP 9.0.1 keine Previews
 * (Task-2-Befund) und haengt an einer Alpha. Roborazzi rendert dieselben
 * Composable-Bildschirme in einem Robolectric-JVM-Test mit der vorhandenen
 * Robolectric-Version, ohne AGP-Wechsel und ohne Geraet. Die Bilder entstehen
 * damit aus demselben Code, den die App zeigt.
 *
 * Jeder Screenshot ist ein eigener Test mit eigener Groesse (`@Config`-
 * Qualifier), damit die Golden-Datei genau eine Formation beschreibt. Die
 * Zustände kommen aus den gebündelten Vertragsdateien (Debug-Fixture), nie aus
 * dem Netz.
 */
object Screenshot {
  /**
   * Ablage der Goldens, relativ zum Modulverzeichnis (Arbeitsverzeichnis des
   * Testtasks). Bewusst im Quellbaum: die Bilder sind Teil der Abnahme.
   */
  const val DIR = "src/testDebug/screenshots"

  /** Statusleiste plus Navigationsleiste als feste Insets, damit Bilder stabil sind. */
  val INSETS: WindowInsets = WindowInsets(top = 24.dp, bottom = 24.dp)

  /** Ein Bild des aktuellen Fensters. `-Pscreenshot.record` schreibt, sonst wird geprüft. */
  @OptIn(ExperimentalRoborazziApi::class)
  fun capture(rule: ComposeContentTestRule, name: String) {
    rule.waitForIdle()
    val record = System.getProperty("fahrplan.screenshot.record") == "true"
    rule
      .onRoot()
      .captureRoboImage(
        filePath = "$DIR/$name.png",
        roborazziOptions =
          RoborazziOptions(
            taskType = if (record) RoborazziTaskType.Record else RoborazziTaskType.Verify
          ),
      )
  }
}

/**
 * Die Fixture-Daten des Prototyps, aus denselben Dateien wie die Debug-App
 * (`res/raw`, bytegleich zu `contracts/fixtures/`).
 */
object ScreenshotFixtures {
  private val context: Context
    get() = ApplicationProvider.getApplicationContext()

  val connections: ConnectionsResult by lazy {
    fahrplanJson
      .decodeFromString<ConnectionsResultDto>(raw(R.raw.connections_ok))
      .toDomain()
  }

  /**
   * Haltestellen der Fixture plus die Zwischenhalte der ersten Verbindung.
   *
   * Die Vertragsdatei `stops_ok.json` enthaelt genau einen Treffer (die echte
   * Antwort auf eine Anfrage). Fuer die Vorschlagsliste kommen die Haltestellen
   * derselben Fixture dazu — dieselben EFA-Namen, nur mehr Zeilen, damit die
   * Liste und die Kuerzung langer Namen sichtbar werden.
   */
  val stops: List<Stop> by lazy {
    val bundled =
      fahrplanJson.decodeFromString<StopsDto>(raw(R.raw.stops_ok)).toDomain()
    val fromTrip =
      connections.connections
        .flatMap { it.legs }
        .flatMap { it.intermediateStops }
        .map { tripStop ->
          Stop(
            id = tripStop.id.orEmpty(),
            name = tripStop.name,
            fullName = tripStop.name,
            place = tripStop.place,
          )
        }
    (bundled + fromTrip).distinctBy { it.id }
  }

  /** Start und Ziel der Fixture-Verbindung. */
  val route: Pair<Stop, Stop> by lazy {
    val first = connections.connections.first()
    val departure = first.legs.first().departure
    val arrival = first.legs.last().arrival
    Stop(
      id = departure?.id.orEmpty(),
      name = departure?.name.orEmpty(),
      fullName = departure?.name,
    ) to
      Stop(id = arrival?.id.orEmpty(), name = arrival?.name.orEmpty(), fullName = arrival?.name)
  }

  /** Die zwei laengsten Haltestellennamen der Fixture als Start und Ziel. */
  val longRoute: Pair<Stop, Stop> by lazy {
    val names =
      connections.connections
        .first()
        .legs
        .first()
        .intermediateStops
        .sortedByDescending { it.name.length }
    Stop(id = names[0].id.orEmpty(), name = names[0].name, fullName = names[0].name) to
      Stop(id = names[1].id.orEmpty(), name = names[1].name, fullName = names[1].name)
  }

  private fun raw(id: Int): String =
    context.resources.openRawResource(id).bufferedReader().use { it.readText() }
}

/**
 * Das Repository der Screenshots: Fixture-Antworten, keine Netzverbindung.
 *
 * [neverAnswers] haelt die Suche offen (Ladezustand), [failure] laesst sie
 * scheitern (Fehlerzustand).
 */
class ScreenshotRepository(
  private val result: ConnectionsResult = ScreenshotFixtures.connections,
  private val stops: List<Stop> = ScreenshotFixtures.stops,
  private val failure: TimetableException? = null,
  private val neverAnswers: Boolean = false,
) : TimetableRepository {

  override suspend fun findStops(query: String, locale: AppLocale): List<Stop> {
    val needle = query.trim()
    if (needle.length < TimetableViewModel.MIN_QUERY_LENGTH) return emptyList()
    return stops.filter { stop ->
      stop.name.contains(needle, ignoreCase = true) ||
        stop.fullName?.contains(needle, ignoreCase = true) == true
    }
  }

  override suspend fun searchConnections(request: SearchRequest): ConnectionsResult {
    failure?.let { throw it }
    if (neverAnswers) awaitCancellation()
    return result
  }

  companion object {
    fun empty(): ScreenshotRepository =
      ScreenshotRepository(result = ScreenshotFixtures.connections.copy(connections = emptyList()))
  }
}

/** Feste Uhr: Datum und Zeit im Bild sind reproduzierbar (Tag der Fixture). */
object ScreenshotClock : FahrplanClock {
  override fun now(): ZonedDateTime = ZonedDateTime.parse("2026-10-18T11:00:00+02:00")
}

/**
 * Der Rahmen eines Bildschirms ohne Navigation: dieselben Insets und dieselbe
 * Theme-Fläche wie in `MainActivity`, damit Standalone-Bilder zum Navigations-
 * bild passen.
 */
@Composable
fun ScreenshotFrame(dark: Boolean = false, content: @Composable () -> Unit) {
  FahrplanTheme(darkTheme = dark) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
      Box(modifier = Modifier.fillMaxSize().windowInsetsPadding(Screenshot.INSETS)) { content() }
    }
  }
}

/**
 * Ein Test der Matrix: Navigation und Fixture-Zustand, ein Bild je Methode.
 *
 * Die Groesse kommt aus `@Config(qualifiers = ...)`, nicht aus einem eigenen
 * Fensterbau — so rendert Robolectric dieselbe Fensterflaeche wie ein Geraet
 * dieser Breite, inklusive der adaptiven List-Detail-Szene ab 600 dp.
 */
abstract class ScreenshotTest {

  @get:Rule val rule: ComposeContentTestRule = createComposeRule()

  protected lateinit var viewModel: TimetableViewModel
  protected lateinit var backStack: NavBackStack<NavKey>

  /** Die Fensterbreite, die die Komposition gesehen hat (fuer die Blattregel). */
  protected var containerWidthDp: Int = 0

  protected fun start(
    repository: TimetableRepository = ScreenshotRepository(),
    dark: Boolean = false,
    locale: AppLocale = AppLocale.GERMAN,
  ) {
    viewModel = TimetableViewModel(repository = repository, clock = ScreenshotClock, locale = locale)
    rule.setContent {
      containerWidthDp = LocalConfiguration.current.screenWidthDp
      FahrplanTheme(darkTheme = dark) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
          backStack = rememberNavBackStack(TimetableRoute, SearchRoute)
          FahrplanNav(viewModel = viewModel, backStack = backStack, insets = Screenshot.INSETS)
        }
      }
    }
    settle()
  }

  /** Start und Ziel waehlen und suchen; die Suche nimmt sich selbst vom Stapel. */
  protected fun search(
    from: Stop = ScreenshotFixtures.route.first,
    to: Stop = ScreenshotFixtures.route.second,
  ) {
    viewModel.selectStop(StopField.START, from)
    viewModel.selectStop(StopField.DESTINATION, to)
    viewModel.search()
    settle()
  }

  /** Vorschlaege fuer den Start; die Wartezeit des Debounce wird uebersprungen. */
  protected fun suggest(query: String = "Bozen") {
    viewModel.focusField(StopField.START)
    viewModel.updateQuery(StopField.START, query)
    shadowOf(Looper.getMainLooper())
      .idleFor(java.time.Duration.ofMillis(TimetableViewModel.DEBOUNCE_MS + 50))
    settle()
  }

  /**
   * Das Detail oeffnen — derselbe Zustand, den ein Tipp auf die Zeile herstellt:
   * kompakt ersetzt es die Liste im vollen Blatt, erweitert steht es daneben.
   */
  protected fun openDetail(index: Int = 0) {
    viewModel.selectConnection(index)
    if (containerWidthDp < 600) viewModel.setSheetSnap(SheetSnap.FULL)
    backStack.add(ConnectionDetailRoute(index))
    settle()
  }

  protected fun setSnap(snap: SheetSnap) {
    viewModel.setSheetSnap(snap)
    settle()
  }

  /** Ein Bildschirm ohne Navigation (Lade-, Leer- und Fehlerzustand). */
  protected fun startTimetable(
    state: TimetableUiState,
    detail: Connection? = null,
    dark: Boolean = false,
  ) {
    rule.setContent {
      ScreenshotFrame(dark = dark) {
        TimetableScreen(
          state = state,
          onOpenSearch = {},
          onSelect = {},
          onSnap = {},
          detail = detail,
          onCloseDetail = {},
        )
      }
    }
    settle()
  }

  protected fun startSearch(state: TimetableUiState, dark: Boolean = false) {
    rule.setContent {
      ScreenshotFrame(dark = dark) {
        SearchScreen(
          state = state,
          onQueryChange = { _, _ -> },
          onFieldFocused = {},
          onFieldBlurred = {},
          onStopSelected = { _, _ -> },
          onDateTimeChange = { _, _, _ -> },
          onSubmit = {},
          onBack = {},
        )
      }
    }
    settle()
  }

  protected fun capture(name: String) = Screenshot.capture(rule, name)

  /** Haupt-Looper leeren, damit ViewModel-Koroutinen und Effekte fertig sind. */
  protected fun settle() {
    shadowOf(Looper.getMainLooper()).idle()
    rule.waitForIdle()
  }
}

/** Der Zustand, den die Zustands-Bildschirme zeigen (Fixture-Antwort plus Flags). */
object ScreenshotStates {
  /** Der Tag der Fixture; die Liste traegt dieselben Daten. */
  private val date: LocalDate = LocalDate.of(2026, 10, 18)
  private val time: LocalTime = LocalTime.of(11, 0)

  fun form(
    from: Stop = ScreenshotFixtures.route.first,
    to: Stop = ScreenshotFixtures.route.second,
  ) = SearchFormState(from = from, to = to, date = date, time = time)

  fun withResult(
    snap: SheetSnap = SheetSnap.PEEK,
    from: Stop = ScreenshotFixtures.route.first,
    to: Stop = ScreenshotFixtures.route.second,
  ) = TimetableUiState(
    form = form(from, to),
    result = ScreenshotFixtures.connections,
    sheetSnap = snap,
  )

  val empty: TimetableUiState
    get() =
      TimetableUiState(
        form = form(),
        result = ScreenshotFixtures.connections.copy(connections = emptyList()),
        sheetSnap = SheetSnap.FULL,
      )

  val loading: TimetableUiState
    get() =
      TimetableUiState(
        form = form(),
        connectionLoading = true,
        sheetSnap = SheetSnap.FULL,
      )

  val error: TimetableUiState
    get() =
      TimetableUiState(
        form = form(),
        error = TimetableError(TimetableErrorKind.TIMEOUT),
        sheetSnap = SheetSnap.FULL,
      )

  /** Der Suchfehler: die Suche bleibt offen, die Meldung steht unter dem Feld. */
  val searchError: TimetableUiState
    get() = TimetableUiState(form = form(), error = TimetableError(TimetableErrorKind.TIMEOUT))

  /** Die laufende Suche: Fortschritt und gesperrter Knopf. */
  val searchLoading: TimetableUiState
    get() = TimetableUiState(form = form(), connectionLoading = true)
}
