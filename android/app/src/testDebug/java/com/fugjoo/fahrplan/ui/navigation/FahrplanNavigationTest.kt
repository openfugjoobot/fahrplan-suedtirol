package com.fugjoo.fahrplan.ui.navigation

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.lifecycle.SavedStateHandle
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.WindowInfo
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.fugjoo.fahrplan.domain.TimetableException
import com.fugjoo.fahrplan.domain.TimetableRepository
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.domain.model.StopPoint
import com.fugjoo.fahrplan.domain.time.FahrplanClock
import com.fugjoo.fahrplan.feature.timetable.SheetSnap
import com.fugjoo.fahrplan.feature.timetable.TimetableErrorKind
import com.fugjoo.fahrplan.feature.timetable.StopField
import com.fugjoo.fahrplan.feature.timetable.TimetableViewModel
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime
import kotlin.math.roundToInt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/**
 * Navigation 3 als einziger Back-Stack.
 *
 * Der Kaltstart ohne gespeicherten Zustand ist `TimetableRoute, SearchRoute`:
 * die Suche liegt oben, die Auskunft darunter. Eine erfolgreiche Suche nimmt
 * die Suche vom Stapel und zeigt das Ergebnis auf Peek. Eine Verbindung kommt
 * als eigene Route obendrauf; Zurueck raeumt genau diese Route weg. Auf
 * kompakter Breite liegt das Detail im persistenten Blatt und **ersetzt** die
 * Liste, auf erweiterter Breite stehen Liste und Detail nebeneinander — dort
 * gibt es keinen Detail-Zurueck-Pfeil.
 *
 * System-Zurueck wird ueber den echten `OnBackPressedDispatcher` ausgeloest,
 * nicht ueber einen nachgebauten Testhaken: nur so ist die Verdrahtung
 * (Navigation-3-Handler plus Blatt-Handler) wirklich geprueft.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-420dpi")
class FahrplanNavigationTest {

  @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

  private val from = Stop(id = "start-id", name = "Bozen", fullName = "Bozen, Bahnhof Bozen")
  private val to = Stop(id = "dest-id", name = "Meran", fullName = "Meran, Bahnhof Meran")

  private val repository = FakeRepository()

  private lateinit var viewModel: TimetableViewModel
  private lateinit var backStack: NavBackStack<NavKey>

  // --- Kaltstart und Suche -------------------------------------------------

  @Test
  fun coldStartWithoutSavedStateIsTimetableUnderSearch() {
    start()

    assertEquals(listOf(TimetableRoute, SearchRoute), backStack.toList())
    rule.onNodeWithTag("search_screen").assertIsDisplayed()
    rule.onAllNodesWithTag("timetable_screen").assertCountEquals(0)
  }

  @Test
  fun aSuccessfulSearchLeavesTheTimetableAtPeek() {
    start()
    search()

    assertEquals(listOf<NavKey>(TimetableRoute), backStack.toList())
    assertEquals(SheetSnap.PEEK, viewModel.uiState.value.sheetSnap)
    rule.onNodeWithTag("timetable_screen").assertIsDisplayed()
    rule.onNodeWithTag("route_summary").assertIsDisplayed()
    rule.onNodeWithTag("connection_list").assertExists()
  }

  @Test
  fun backFromSearchKeepsTheForm() {
    start()
    viewModel.selectStop(StopField.START, from)
    viewModel.selectStop(StopField.DESTINATION, to)
    viewModel.updateDateTime(LocalDate.of(2026, 12, 30), LocalTime.of(7, 5), arrival = true)
    settle()

    pressBack()

    assertEquals(listOf<NavKey>(TimetableRoute), backStack.toList())
    val form = viewModel.uiState.value.form
    assertEquals(from, form.from)
    assertEquals(to, form.to)
    assertEquals(LocalDate.of(2026, 12, 30), form.date)
    assertEquals(LocalTime.of(7, 5), form.time)
    assertTrue(form.arrival)

    // Wieder geoeffnet stehen dieselben Werte im Formular.
    rule.onNodeWithTag("route_summary").performClick()
    settle()
    assertEquals(listOf(TimetableRoute, SearchRoute), backStack.toList())
    rule.onNodeWithTag("field_start").assertTextContains(from.displayName)
    rule.onNodeWithTag("field_destination").assertTextContains(to.displayName)
  }

  // --- Detail auf kompakter Breite -----------------------------------------

  @Test
  fun selectingAConnectionOpensItsDetailInsideTheSheet() {
    start()
    search()
    openFirstDetail()

    assertEquals(listOf<NavKey>(TimetableRoute, ConnectionDetailRoute(0)), backStack.toList())
    assertEquals(SheetSnap.FULL, viewModel.uiState.value.sheetSnap)
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()
    rule.onNodeWithTag("detail_back").assertIsDisplayed()
    // Die Karte bleibt oben: das Detail ersetzt die Liste, nicht den Gastgeber.
    rule.onNodeWithTag("map_placeholder").assertIsDisplayed()
    rule.onAllNodesWithTag("connection_list").assertCountEquals(0)
  }

  @Test
  fun backFromTheDetailReturnsToTheList() {
    start()
    search()
    openFirstDetail()

    pressBack()

    assertEquals(listOf<NavKey>(TimetableRoute), backStack.toList())
    assertEquals(SheetSnap.PEEK, viewModel.uiState.value.sheetSnap)
    assertNull(viewModel.uiState.value.selectedConnection)
    rule.onAllNodesWithTag("connection_detail").assertCountEquals(0)
    rule.onNodeWithTag("connection_list").assertExists()
  }

  @Test
  fun backWithTheExpandedSheetCollapsesToPeekInsteadOfLeaving() {
    start()
    search()
    viewModel.setSheetSnap(SheetSnap.FULL)
    settle()

    pressBack()

    assertEquals(listOf<NavKey>(TimetableRoute), backStack.toList())
    assertEquals(SheetSnap.PEEK, viewModel.uiState.value.sheetSnap)
    assertFalse("Die Activity darf nicht beendet werden", rule.activity.isFinishing)
  }

  @Test
  fun aRefetchWithFewerResultsDropsTheOpenDetail() {
    start()
    search()
    openFirstDetail()
    repository.connections = 1

    viewModel.search()
    settle()

    assertEquals(listOf<NavKey>(TimetableRoute), backStack.toList())
    assertNull(viewModel.uiState.value.selectedConnection)
    rule.onAllNodesWithTag("connection_detail").assertCountEquals(0)
  }

  @Test
  fun aNewSearchDropsTheDetailRoute() {
    start()
    search()
    openFirstDetail()

    viewModel.search()
    settle()

    assertEquals(listOf<NavKey>(TimetableRoute), backStack.toList())
    rule.onAllNodesWithTag("connection_detail").assertCountEquals(0)
  }

  // --- Detail auf erweiterter Breite ---------------------------------------

  @Test
  @Config(qualifiers = "w900dp-h700dp-420dpi")
  fun expandedWidthShowsListAndDetailSideBySideWithoutABackArrow() {
    start()
    search()
    openFirstDetail()

    assertEquals(listOf<NavKey>(TimetableRoute, ConnectionDetailRoute(0)), backStack.toList())
    rule.onNodeWithTag("connection_list").assertIsDisplayed()
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()
    // In der List-Detail-Szene fuehrt der System-Zurueck; kein zweiter Pfeil.
    rule.onAllNodesWithTag("detail_back").assertCountEquals(0)
  }

  @Test
  @Config(qualifiers = "w900dp-h700dp-420dpi")
  fun expandedBackClosesOnlyTheDetailPane() {
    start()
    search()
    openFirstDetail()

    pressBack()

    assertEquals(listOf<NavKey>(TimetableRoute), backStack.toList())
    rule.onNodeWithTag("connection_list").assertIsDisplayed()
    rule.onAllNodesWithTag("connection_detail").assertCountEquals(0)
  }

  // --- Groessenwechsel mit offenem Detail ----------------------------------

  @Test
  fun compactResizeWithOpenDetailMovesItIntoTheFullSheet() {
    val window = TestWindowInfo(widthDp = 900f, heightDp = 700f, density = rule.density.density)
    startWith(window)
    search()
    viewModel.selectConnection(0)
    backStack.add(ConnectionDetailRoute(0))
    settle()
    assertEquals(SheetSnap.PEEK, viewModel.uiState.value.sheetSnap)

    window.resizeWidth(400f)
    settle()

    assertEquals(SheetSnap.FULL, viewModel.uiState.value.sheetSnap)
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()
    // Der Detailinhalt, nicht nur die Kopfzeile, liegt im sichtbaren Blatt.
    rule.onAllNodesWithTag("detail_leg")[0].assertIsDisplayed()
  }

  @Test
  fun compactResizeWithoutDetailKeepsTheSheetAtPeek() {
    val window = TestWindowInfo(widthDp = 900f, heightDp = 700f, density = rule.density.density)
    startWith(window)
    search()
    assertEquals(SheetSnap.PEEK, viewModel.uiState.value.sheetSnap)

    window.resizeWidth(400f)
    settle()

    assertEquals(SheetSnap.PEEK, viewModel.uiState.value.sheetSnap)
  }

  // --- Insets --------------------------------------------------------------

  @Test
  fun searchStaysOutOfTheSystemBars() {
    start()

    val bounds = rule.onNodeWithTag("search_screen").getUnclippedBoundsInRoot()

    assertTrue("Statusleiste: ${bounds.top}", bounds.top >= 47.dp)
    rule.onNodeWithTag("search_back").assertIsDisplayed()
  }

  // --- Wiederherstellung ---------------------------------------------------

  @Test
  fun theOpenDetailSurvivesStateRestoration() {
    start(useRestorationTester = true)
    search()
    openFirstDetail()
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()

    restoration.emulateSavedInstanceStateRestore()
    settle()

    // Der Back-Stack (nicht die Netz-Antwort) wird wiederhergestellt; das
    // Detail bleibt offen, weil das ViewModel noch dasselbe Ergebnis haelt.
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()
  }

  // --- Prozessneustart (neue ViewModel-Instanz) -----------------------------

  @Test
  fun processDeathKeepsTheOpenDetailAndTheSelection() {
    startForProcessDeath()
    search()
    openFirstDetail()
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()
    val requestsBefore = repository.searchRequests.size

    surviveProcessDeath()

    assertEquals(requestsBefore + 1, repository.searchRequests.size)
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()
    // Kompakt ersetzt das Detail die Liste; der Inhalt beweist die Auswahl.
    rule.onNodeWithText("R 16130").assertIsDisplayed()
    assertEquals(0, viewModel.uiState.value.selectedConnection)
    assertFalse(viewModel.uiState.value.reloadPending)

    // Weitere Recomposition/Zeit loest keinen zweiten Abruf aus.
    settle()
    assertEquals(requestsBefore + 1, repository.searchRequests.size)
  }

  @Test
  fun processDeathWithFewerResultsPopsTheDetailRoute() {
    startForProcessDeath()
    search()
    viewModel.setSheetSnap(SheetSnap.FULL)
    settle()
    rule.onAllNodesWithTag("connection_row")[2].performClick()
    settle()
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()
    repository.connections = 1
    val requestsBefore = repository.searchRequests.size

    surviveProcessDeath()

    assertEquals(requestsBefore + 1, repository.searchRequests.size)
    rule.onAllNodesWithTag("connection_detail").assertCountEquals(0)
    rule.onNodeWithTag("connection_list").assertIsDisplayed()
    assertNull(viewModel.uiState.value.selectedConnection)
    assertNull(viewModel.uiState.value.error)
  }

  @Test
  fun aFailedReloadShowsTheErrorAndTheList() {
    startForProcessDeath()
    search()
    openFirstDetail()
    repository.error = TimetableException("efa_timeout")
    val requestsBefore = repository.searchRequests.size

    surviveProcessDeath()

    assertEquals(requestsBefore + 1, repository.searchRequests.size)
    rule.onNodeWithTag("results_error").assertIsDisplayed()
    rule.onAllNodesWithTag("connection_detail").assertCountEquals(0)
    assertNull(viewModel.uiState.value.selectedConnection)
    assertEquals(TimetableErrorKind.TIMEOUT, viewModel.uiState.value.error?.kind)
  }

  // --- Helfer --------------------------------------------------------------

  private lateinit var restoration: StateRestorationTester
  private lateinit var savedState: SavedStateHandle

  /** Prozessneustart-Vorbereitung: eigener Handle, wiederherstellbarer Inhalt. */
  private fun startForProcessDeath() {
    savedState = SavedStateHandle()
    viewModel = viewModelWith(savedState)
    restoration = StateRestorationTester(rule)
    restoration.setContent {
      FahrplanTheme(darkTheme = false) { FahrplanNav(viewModel = viewModel) }
    }
    settle()
  }

  /** Neue ViewModel-Instanz auf demselben gespeicherten Zustand (Prozess tot). */
  private fun surviveProcessDeath() {
    viewModel = viewModelWith(savedState)
    restoration.emulateSavedInstanceStateRestore()
    settle()
  }

  private fun viewModelWith(handle: SavedStateHandle) =
    TimetableViewModel(
      repository = repository,
      clock = FixedClock,
      locale = AppLocale.GERMAN,
      savedStateHandle = handle,
    )

  /** Start mit einer steuerbaren Fensterbreite (Rotation/Faltung im Test). */
  private fun startWith(window: WindowInfo) {
    viewModel =
      TimetableViewModel(
        repository = repository,
        clock = FixedClock,
        locale = AppLocale.GERMAN,
      )
    rule.setContent {
      CompositionLocalProvider(LocalWindowInfo provides window) {
        FahrplanTheme(darkTheme = false) {
          backStack = rememberNavBackStack(TimetableRoute, SearchRoute)
          FahrplanNav(
            viewModel = viewModel,
            backStack = backStack,
            insets = WindowInsets(top = 48.dp, bottom = 24.dp),
          )
        }
      }
    }
    settle()
  }

  private fun start(useRestorationTester: Boolean = false) {
    viewModel =
      TimetableViewModel(
        repository = repository,
        clock = FixedClock,
        locale = AppLocale.GERMAN,
      )
    if (useRestorationTester) {
      restoration = StateRestorationTester(rule)
      restoration.setContent {
        FahrplanTheme(darkTheme = false) { FahrplanNav(viewModel = viewModel) }
      }
    } else {
      rule.setContent {
        FahrplanTheme(darkTheme = false) {
          backStack = rememberNavBackStack(TimetableRoute, SearchRoute)
          FahrplanNav(
            viewModel = viewModel,
            backStack = backStack,
            insets = WindowInsets(top = 48.dp, bottom = 24.dp),
          )
        }
      }
    }
    settle()
  }

  private fun search() {
    viewModel.selectStop(StopField.START, from)
    viewModel.selectStop(StopField.DESTINATION, to)
    viewModel.search()
    settle()
  }

  private fun openFirstDetail() {
    viewModel.setSheetSnap(SheetSnap.FULL)
    settle()
    rule.onAllNodesWithTag("connection_row")[0].performClick()
    settle()
  }

  private fun pressBack() {
    rule.runOnUiThread { rule.activity.onBackPressedDispatcher.onBackPressed() }
    settle()
  }

  /** Haupt-Looper leeren, damit ViewModel-Koroutinen und Effekte fertig sind. */
  private fun settle() {
    shadowOf(Looper.getMainLooper()).idle()
    rule.waitForIdle()
  }
}

/** Eine feste Uhr: der Kaltstart ist reproduzierbar. */
private object FixedClock : FahrplanClock {
  override fun now(): ZonedDateTime = ZonedDateTime.parse("2026-12-29T08:00:00+01:00")
}

/** Liefert Verbindungen ohne Netz; die Vorschlagssuche bleibt leer. */
private class FakeRepository(var connections: Int = 3) : TimetableRepository {
  val searchRequests = mutableListOf<SearchRequest>()
  var error: TimetableException? = null

  override suspend fun findStops(query: String, locale: AppLocale): List<Stop> = emptyList()

  override suspend fun searchConnections(request: SearchRequest): ConnectionsResult {
    searchRequests += request
    error?.let { throw it }
    return ConnectionsResult(
      origin = request.from.displayName,
      destination = request.to.displayName,
      connections = (0 until connections).map(::connection),
    )
  }

  private fun connection(index: Int): Connection {
    val clock = "%02d:%02d".format(11 + index, 36)
    return Connection(
      depart = clock,
      arrive = clock,
      duration = "00:39",
      interchange = 0,
      legs =
        listOf(
          Leg(
            line = "1613$index",
            product = "Regionalzug",
            symbol = "REG",
            code = "0",
            destination = "Meran",
            durationMin = 39,
            departure =
              StopPoint(
                name = "Bozen, Bahnhof Bozen",
                platform = "1A",
                planned = clock,
                realtime = clock,
                date = "2026-12-29",
                punctuality = Punctuality.Known(0),
              ),
            arrival =
              StopPoint(
                name = "Meran, Bahnhof Meran",
                platform = "1",
                planned = clock,
                realtime = clock,
                date = "2026-12-29",
                punctuality = Punctuality.Known(0),
              ),
            modeType = "6",
          )
        ),
    )
  }
}

/** Fensterbreite, die der Test aendern kann — Rotation ohne Activity-Neubau. */
private class TestWindowInfo(widthDp: Float, heightDp: Float, private val density: Float) :
  WindowInfo {
  private val size =
    mutableStateOf(
      IntSize((widthDp * density).roundToInt(), (heightDp * density).roundToInt())
    )

  override val isWindowFocused: Boolean get() = true
  override val containerSize: IntSize get() = size.value

  fun resizeWidth(widthDp: Float) {
    size.value = IntSize((widthDp * density).roundToInt(), size.value.height)
  }
}
