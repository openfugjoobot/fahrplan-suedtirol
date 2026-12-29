package com.fugjoo.fahrplan.feature.results

import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SheetState
import androidx.compose.material3.SheetValue
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotDisplayed
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.domain.model.StopPoint
import com.fugjoo.fahrplan.feature.timetable.SearchFormState
import com.fugjoo.fahrplan.feature.timetable.SheetSnap
import com.fugjoo.fahrplan.feature.timetable.TimetableError
import com.fugjoo.fahrplan.feature.timetable.TimetableErrorKind
import com.fugjoo.fahrplan.feature.timetable.TimetableScreen
import com.fugjoo.fahrplan.feature.timetable.TimetableUiState
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import java.time.LocalDate
import java.time.LocalTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * Das persistente Verbindungsblatt und sein Gastgeber.
 *
 * Geprueft werden die drei Zusagen des Blatts: es gibt keinen versteckten
 * Zustand, Peek zeigt 35 % der Flaeche und Full bleibt unter Kopfzeile und
 * Routenkarte. Dazu die Zustaende der Liste (Laden, Fehler, leer, noch keine
 * Suche) und die Auswahl.
 *
 * Kein Test spricht mit dem Netz; jede Verbindung kommt aus einer Fixture.
 */
@OptIn(ExperimentalMaterial3Api::class)
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-420dpi")
class TimetableSheetTest {

  @get:Rule val rule = createComposeRule()

  private val date = LocalDate.of(2026, 12, 29)
  private val time = LocalTime.of(11, 30)

  private val bozen = Stop(id = "1", name = "Bozen", fullName = "Bozen, Bahnhof Bozen")
  private val meran = Stop(id = "2", name = "Meran", fullName = "Meran, Bahnhof Meran")

  // --- Peek, Full, kein versteckter Zustand --------------------------------

  @Test
  fun sheetStartsAtPeekAndExpandsToTheFullHeight() {
    lateinit var sheetState: SheetState
    val snaps = mutableListOf<SheetSnap>()
    var expand by mutableStateOf(false)

    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        sheetState = rememberTimetableSheetState(SheetSnap.PEEK) { snaps += it }
        TimetableSheet(
          state = state(connections = 4),
          onSelect = {},
          onSnap = { snaps += it },
          sheetState = sheetState,
        )
        LaunchedEffect(expand) { if (expand) sheetState.expand() }
      }
    }
    rule.waitForIdle()

    assertEquals(SheetValue.PartiallyExpanded, sheetState.currentValue)
    val region = rule.onNodeWithTag("timetable_region").getUnclippedBoundsInRoot()
    val peekTop = rule.onNodeWithTag("timetable_sheet").getUnclippedBoundsInRoot().top
    // Peek ist die obere Stufe: die letzte Verbindung liegt noch unter dem Rand.
    rule.onAllNodesWithTag("connection_row").onLast().assertIsNotDisplayed()

    rule.runOnIdle { expand = true }
    rule.waitForIdle()

    assertEquals(SheetValue.Expanded, sheetState.currentValue)
    assertTrue("Full muss gemeldet werden", snaps.contains(SheetSnap.FULL))
    val fullTop = rule.onNodeWithTag("timetable_sheet").getUnclippedBoundsInRoot().top
    assertTrue("Full liegt ueber Peek", fullTop < peekTop)

    // Peek deckt 35 % der Flaeche: der Unterschied der Oberkanten ist der Rest.
    val hiddenFraction = (peekTop - fullTop) / (region.bottom - region.top)
    assertEquals(0.65f, hiddenFraction, 0.06f)

    rule.onAllNodesWithTag("connection_row").onLast().assertIsDisplayed()
  }

  @Test
  fun sheetHasNoHiddenState() {
    lateinit var sheetState: SheetState
    var attempt by mutableStateOf(false)
    var failure: Throwable? = null

    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        sheetState = rememberTimetableSheetState(SheetSnap.PEEK) {}
        TimetableSheet(
          state = state(connections = 2),
          onSelect = {},
          onSnap = {},
          sheetState = sheetState,
        )
        LaunchedEffect(attempt) {
          if (attempt) failure = runCatching { sheetState.hide() }.exceptionOrNull()
        }
      }
    }
    rule.runOnIdle { attempt = true }
    rule.waitForIdle()

    // `skipHiddenState` ist keine Absicht, sondern eine Zusage: der Versuch
    // scheitert, statt das Blatt verschwinden zu lassen.
    assertTrue("hide() muss mit skipHiddenState scheitern", failure is IllegalStateException)
    assertEquals(SheetValue.PartiallyExpanded, sheetState.currentValue)
    rule.onNodeWithTag("timetable_sheet").assertIsDisplayed()
  }

  @Test
  fun snapFromTheStateIsFollowed() {
    var uiState by mutableStateOf(state(connections = 4, sheetSnap = SheetSnap.PEEK))

    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        TimetableScreen(state = uiState, onOpenSearch = {}, onSelect = {}, onSnap = {})
      }
    }
    rule.waitForIdle()
    rule.onAllNodesWithTag("connection_row").onLast().assertIsNotDisplayed()

    // Voll: die Kopfzeile und die Routenkarte bleiben sichtbar, das Blatt
    // endet unter ihnen.
    rule.runOnIdle { uiState = uiState.copy(sheetSnap = SheetSnap.FULL) }
    rule.waitForIdle()

    rule.onNodeWithText("timetable·south tyrol").assertIsDisplayed()
    rule.onNodeWithTag("route_summary").assertIsDisplayed()
    val card = rule.onNodeWithTag("route_summary").getUnclippedBoundsInRoot()
    val sheetTop = rule.onNodeWithTag("timetable_sheet").getUnclippedBoundsInRoot().top
    assertTrue("Full muss unter der Routenkarte bleiben", sheetTop >= card.bottom - 1.dp)
    rule.onAllNodesWithTag("connection_row").onLast().assertIsDisplayed()

    // Zurueck auf Peek (der Weg, den Task 7 fuer die Zurueck-Taste nimmt).
    rule.runOnIdle { uiState = uiState.copy(sheetSnap = SheetSnap.PEEK) }
    rule.waitForIdle()
    rule.onAllNodesWithTag("connection_row").onLast().assertIsNotDisplayed()
  }

  // --- Liste und Zustaende --------------------------------------------------

  @Test
  fun connectionListIsScrollableAndShowsEveryRow() {
    setFull(state(connections = 3, sheetSnap = SheetSnap.FULL))

    rule.onNodeWithTag("connection_list").assert(hasScrollAction())
    rule.onAllNodesWithTag("connection_row").assertCountEquals(3)
  }

  @Test
  fun selectedConnectionIsMarked() {
    setFull(state(connections = 3, selected = 1, sheetSnap = SheetSnap.FULL))

    rule.onAllNodesWithTag("connection_row")[1].assertIsSelected()
    rule.onAllNodesWithTag("connection_row")[0].assertIsNotSelected()
  }

  @Test
  fun tappingARowReportsItsIndex() {
    var picked = -1
    setFull(state(connections = 3, sheetSnap = SheetSnap.FULL), onSelect = { picked = it })

    rule.onAllNodesWithTag("connection_row")[2].performClick()

    assertEquals(2, picked)
  }

  @Test
  fun thereIsNoEarlierOrLaterAction() {
    // Das Blaettern beginnt in einem eigenen Paket; ein Knopf ohne Wirkung
    // waere ein Versprechen ohne Deckung.
    setFull(state(connections = 2, sheetSnap = SheetSnap.FULL))

    rule.onAllNodesWithText("Earlier").assertCountEquals(0)
    rule.onAllNodesWithText("Later").assertCountEquals(0)
  }

  @Test
  fun loadingSaysThatConnectionsAreBeingSearched() {
    setFull(state(connections = 0, result = false, loading = true, sheetSnap = SheetSnap.FULL))

    rule.onNodeWithTag("results_loading").assertIsDisplayed()
    rule.onNodeWithText("Searching connections").assertIsDisplayed()
    rule.onAllNodesWithTag("connection_row").assertCountEquals(0)
  }

  @Test
  fun errorIsShownInsteadOfTheList() {
    setFull(
      state(
        connections = 0,
        result = false,
        error = TimetableError(TimetableErrorKind.UNEXPECTED),
        sheetSnap = SheetSnap.FULL,
      )
    )

    rule.onNodeWithTag("results_error").assertIsDisplayed()
    rule.onNodeWithText("Unexpected error.").assertIsDisplayed()
    rule.onAllNodesWithTag("connection_row").assertCountEquals(0)
  }

  @Test
  fun emptyResultSaysNoConnectionFound() {
    setFull(state(connections = 0, sheetSnap = SheetSnap.FULL))

    rule.onNodeWithTag("results_empty").assertIsDisplayed()
    rule.onNodeWithText("No connection found").assertIsDisplayed()
  }

  @Test
  fun beforeTheFirstSearchTheSheetAsksForStartAndDestination() {
    setFull(state(connections = 0, result = false, sheetSnap = SheetSnap.FULL))

    rule.onNodeWithTag("results_prompt").assertIsDisplayed()
    rule.onNodeWithText("Choose start and destination to see connections.").assertIsDisplayed()
    // Vor der ersten Suche steht kein „keine Verbindung“.
    rule.onAllNodesWithText("No connection found").assertCountEquals(0)
  }

  // --- Karte und Gastgeber --------------------------------------------------

  @Test
  fun mapAreaIsANeutralPlaceholderWithoutActions() {
    setFull(state(connections = 2, sheetSnap = SheetSnap.FULL))

    rule.onNodeWithTag("map_placeholder").assertIsDisplayed()
    rule.onNodeWithText("Map view follows in a later step.").assertIsDisplayed()
    val node = rule.onNodeWithTag("map_placeholder").fetchSemanticsNode()
    assertFalse("Die Karte ist nicht bedienbar", node.config.contains(SemanticsActions.OnClick))
  }

  @Test
  fun hostKeepsTopBarAndRouteSummary() {
    setFull(state(connections = 2, sheetSnap = SheetSnap.FULL))

    rule.onNodeWithText("timetable·south tyrol").assertIsDisplayed()
    rule.onNodeWithTag("route_summary").assertIsDisplayed()
    rule.onNodeWithText(bozen.displayName).assertIsDisplayed()
    rule.onNodeWithText(meran.displayName).assertIsDisplayed()
  }

  @Test
  @Config(qualifiers = "w360dp-h640dp-420dpi")
  fun longNamesAtFontScale15KeepTimesVisible() {
    val longFrom =
      Stop(
        id = "start-id",
        name = "Bolzano, Autostazione",
        fullName = "Bolzano, Autostazione - Stazione delle corriere",
      )
    val longTo =
      Stop(
        id = "dest-id",
        name = "Bressanone, Ospedale",
        fullName = "Bressanone, Ospedale - Ospedale di Bressanone",
      )

    rule.setContent {
      val density = LocalDensity.current
      CompositionLocalProvider(LocalDensity provides Density(density.density, fontScale = 1.5f)) {
        FahrplanTheme(darkTheme = false) {
          TimetableScreen(
            state = state(connections = 2, from = longFrom, to = longTo, sheetSnap = SheetSnap.FULL),
            onOpenSearch = {},
            onSelect = {},
            onSnap = {},
          )
        }
      }
    }

    rule.onNodeWithTag("route_summary").assertIsDisplayed()
    rule.onAllNodesWithTag("connection_row")[0].assertIsDisplayed()
    rule.onAllNodesWithText("11:36", useUnmergedTree = true).onFirst().assertIsDisplayed()
  }

  // --- Peek im kurzen Fenster ----------------------------------------------

  @Test
  fun peekHeightIsAThirdOnTallWindowsAndAtLeastOneRowOnShortOnes() {
    assertEquals(245f, sheetPeekHeight(700.dp, fontScale = 1f, bottomInset = 0.dp).value, 0.01f)
    assertEquals(180.dp, sheetPeekHeight(240.dp, fontScale = 1f, bottomInset = 0.dp))
    assertEquals(100.dp, sheetPeekHeight(100.dp, fontScale = 1f, bottomInset = 0.dp))
    // Grosse Schrift und Systemleiste heben die Untergrenze ...
    assertEquals(228.dp, sheetPeekHeight(400.dp, fontScale = 1f, bottomInset = 48.dp))
    assertEquals(288.dp, sheetPeekHeight(400.dp, fontScale = 1.5f, bottomInset = 48.dp))
    // ... aber nie ueber die verfuegbare Flaeche.
    assertEquals(240.dp, sheetPeekHeight(240.dp, fontScale = 1.5f, bottomInset = 48.dp))
  }

  @Test
  @Config(qualifiers = "w400dp-h500dp-420dpi", fontScale = 1.5f)
  fun largeFontWithNavigationBarKeepsTheWholeFirstRowAboveTheBar() {
    // Kurzes Fenster, 1,5-fache Schrift, 24 dp untere Systemleiste: die
    // Peek-Hoehe muss mit der Schrift wachsen, sonst schneidet die Kante die
    // Zeile ab (siehe Golden results_peek_font150_400x500).
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        TimetableSheet(
          state = state(connections = 4),
          onSelect = {},
          onSnap = {},
          bottomInset = 24.dp,
        )
      }
    }
    rule.waitForIdle()

    val region = rule.onNodeWithTag("timetable_region").getUnclippedBoundsInRoot()
    val handle = rule.onNodeWithTag("sheet_handle", useUnmergedTree = true).getUnclippedBoundsInRoot()
    val row = rule.onAllNodesWithTag("connection_row")[0].getUnclippedBoundsInRoot()

    // Die konfigurierte Peek-Hoehe reicht vom Blattrand bis zur Fensterkante;
    // die Systemleiste ist darin als Platz fuer den Inhalt enthalten.
    val actualPeek = region.bottom - handle.top
    val expectedPeek =
      sheetPeekHeight(region.bottom - region.top, fontScale = 1.5f, bottomInset = 24.dp)
    // Unabhaengig vom Implementierungsausdruck gepinnt: 180 dp Grundmass,
    // 0,5 x 120 dp Schriftzuwachs, 24 dp Systemleiste.
    val requiredPeek = 180.dp + 60.dp + 24.dp
    assertTrue(
      "Peek waechst mit 1,5-facher Schrift: $actualPeek < $requiredPeek",
      actualPeek >= requiredPeek - 1.dp,
    )
    assertTrue(
      "Zeile endet ueber der Systemleiste: ${row.bottom} > ${region.bottom - 24.dp}",
      row.bottom <= region.bottom - 24.dp + 0.5.dp,
    )
    rule.onAllNodesWithTag("connection_row")[0].assertIsDisplayed()
  }

  @Test
  @Config(qualifiers = "w400dp-h400dp-420dpi")
  fun simulatedNavigationBarLeavesTheFirstRowAboveTheBar() {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        TimetableSheet(state = state(connections = 4), onSelect = {}, onSnap = {}, bottomInset = 48.dp)
      }
    }
    rule.waitForIdle()

    val root = rule.onRoot().getUnclippedBoundsInRoot()
    val region = rule.onNodeWithTag("timetable_region").getUnclippedBoundsInRoot()
    val handle = rule.onNodeWithTag("sheet_handle", useUnmergedTree = true).getUnclippedBoundsInRoot()
    val row = rule.onAllNodesWithTag("connection_row")[0].getUnclippedBoundsInRoot()

    val actualPeek = region.bottom - handle.top
    // 180 dp Grundmass plus 48 dp Systemleiste, unabhaengig von der Funktion.
    assertEquals(228f, actualPeek.value, 1f)
    assertTrue("Zeile liegt ueber der Systemleiste", row.bottom <= root.bottom - 48.dp + 0.5.dp)
    rule.onAllNodesWithTag("connection_row")[0].assertIsDisplayed()
  }

  @Test
  @Config(qualifiers = "w400dp-h400dp-420dpi")
  fun emptyAtShortPeekStaysInsideTheVisibleSheet() {
    setPeek(state(connections = 0))

    val sheet = rule.onNodeWithTag("timetable_sheet").getUnclippedBoundsInRoot()
    val message = rule.onNodeWithTag("results_empty").getUnclippedBoundsInRoot()
    assertTrue("Leerzustand beginnt im Blatt: ${message.top} < ${sheet.top}", message.top >= sheet.top)
    assertTrue("Leerzustand endet nicht unter dem Blatt", message.bottom <= sheet.bottom + 0.5.dp)
    rule.onNodeWithTag("results_empty").assertIsDisplayed()
  }

  @Test
  @Config(qualifiers = "w400dp-h400dp-420dpi")
  fun errorAtShortPeekStaysInsideTheVisibleSheet() {
    setPeek(
      state(
        connections = 0,
        result = false,
        error = TimetableError(TimetableErrorKind.UNEXPECTED),
      )
    )

    val sheet = rule.onNodeWithTag("timetable_sheet").getUnclippedBoundsInRoot()
    val message = rule.onNodeWithTag("results_error").getUnclippedBoundsInRoot()
    assertTrue("Fehler beginnt im Blatt", message.top >= sheet.top)
    assertTrue("Fehler endet nicht unter dem Blatt", message.bottom <= sheet.bottom + 0.5.dp)
    rule.onNodeWithTag("results_error").assertIsDisplayed()
  }

  @Test
  @Config(qualifiers = "w400dp-h400dp-420dpi")
  fun mapHintIsHiddenWhenOnlyAThinStripRemains() {
    setPeek(state(connections = 2))

    rule.onAllNodesWithText("Map view follows in a later step.").assertCountEquals(0)
  }

  // --- Ansagen fuer TalkBack ------------------------------------------------

  @Test
  fun loadingIsAPoliteLiveRegion() {
    setFull(state(connections = 0, result = false, loading = true, sheetSnap = SheetSnap.FULL))

    rule
      .onNodeWithTag("results_loading")
      .assert(
        SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite)
      )
  }

  @Test
  fun emptyResultIsAPoliteLiveRegion() {
    setFull(state(connections = 0, sheetSnap = SheetSnap.FULL))

    rule
      .onNodeWithTag("results_empty")
      .assert(
        SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite)
      )
  }

  @Test
  fun errorIsAnAssertiveLiveRegion() {
    setFull(
      state(
        connections = 0,
        result = false,
        error = TimetableError(TimetableErrorKind.UNEXPECTED),
        sheetSnap = SheetSnap.FULL,
      )
    )

    rule
      .onNodeWithTag("results_error")
      .assert(
        SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Assertive)
      )
  }

  // --- Helfer ---------------------------------------------------------------

  private fun setPeek(uiState: TimetableUiState) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        TimetableScreen(state = uiState, onOpenSearch = {}, onSelect = {}, onSnap = {})
      }
    }
    rule.waitForIdle()
  }

  private fun setFull(uiState: TimetableUiState, onSelect: (Int) -> Unit = {}) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        TimetableScreen(state = uiState, onOpenSearch = {}, onSelect = onSelect, onSnap = {})
      }
    }
    rule.waitForIdle()
  }

  private fun state(
    connections: Int,
    selected: Int? = null,
    loading: Boolean = false,
    error: TimetableError? = null,
    result: Boolean = true,
    sheetSnap: SheetSnap = SheetSnap.PEEK,
    from: Stop? = bozen,
    to: Stop? = meran,
  ) =
    TimetableUiState(
      form = SearchFormState(from = from, to = to, date = date, time = time),
      connectionLoading = loading,
      result = if (result) ConnectionsResult(origin = from?.displayName, destination = to?.displayName, connections = (0 until connections).map(::connection)) else null,
      selectedConnection = selected,
      sheetSnap = sheetSnap,
      error = error,
    )

  private fun connection(index: Int): Connection {
    val departHour = 11 + (index * 25) / 60
    val departMinute = (36 + index * 25) % 60
    val clock = "%02d:%02d".format(departHour, departMinute)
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
            departure = StopPoint(name = "Bozen, Bahnhof Bozen", planned = clock, realtime = clock, date = "2026-12-29", punctuality = Punctuality.Known(0)),
            arrival = StopPoint(name = "Meran, Bahnhof Meran", planned = clock, realtime = clock, date = "2026-12-29", punctuality = Punctuality.Known(0)),
            modeType = "6",
          )
        ),
    )
  }
}
