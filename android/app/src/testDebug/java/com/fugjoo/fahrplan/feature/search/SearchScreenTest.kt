package com.fugjoo.fahrplan.feature.search

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.feature.timetable.SearchFormState
import com.fugjoo.fahrplan.feature.timetable.StopField
import com.fugjoo.fahrplan.feature.timetable.TimetableError
import com.fugjoo.fahrplan.feature.timetable.TimetableErrorKind
import com.fugjoo.fahrplan.feature.timetable.TimetableUiState
import com.fugjoo.fahrplan.ui.components.FahrplanTopBar
import com.fugjoo.fahrplan.ui.components.RouteSummaryCard
import com.fugjoo.fahrplan.ui.components.text
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import java.time.LocalDate
import java.time.LocalTime
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * Verhalten der geoeffneten und der kompakten Suche.
 *
 * Robolectric statt Geraet: die Tests brauchen echte Ressourcen (Strings in drei
 * Sprachen, Markenschrift, Theme) und keine Pixel. Deshalb liegt die Datei in
 * `testDebug` wie `ThemeTest`: `createComposeRule()` startet die
 * `ComponentActivity` aus `ui-test-manifest`, die es nur in der Debug-Variante
 * gibt.
 *
 * Kein Test spricht mit dem Netz. `SearchScreen` ist zustandslos; jeder Test
 * gibt den Zustand vor und prueft, welche Rueckrufe die Bedienung ausloest.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-420dpi")
class SearchScreenTest {

  @get:Rule val rule = createComposeRule()

  private val date = LocalDate.of(2026, 12, 29)
  private val time = LocalTime.of(9, 5)

  private val bozen = Stop(id = "bozen-id", name = "Bozen", fullName = "Bozen, Busbahnhof")
  private val meran = Stop(id = "meran-id", name = "Meran", fullName = "Meran, Therme")
  private val longFrom =
    Stop(
      id = "start-id",
      name = "Bolzano, Autostazione",
      fullName = "Bolzano, Autostazione - Stazione delle corriere",
    )
  private val longTo =
    Stop(
      id = "dest-id",
      name = "Bressanone, Ospedale",
      fullName = "Bressanone, Ospedale - Ospedale di Bressanone",
    )

  // --- Kopfzeile ------------------------------------------------------------

  @Test
  fun topBarShowsOnlyBrandAndTitle() {
    rule.setContent { FahrplanTheme(darkTheme = false) { FahrplanTopBar() } }

    rule.onNodeWithText("timetable·south tyrol").assertIsDisplayed()
    // Keine funktionslosen Meldungs- oder Einstellungsknoepfe im Prototyp.
    rule.onAllNodes(hasClickAction()).assertCountEquals(0)
  }

  // --- Geoeffnete und kompakte Suche ---------------------------------------

  @Test
  fun coldStartWithoutARouteShowsTheOpenSearch() {
    setHost(state())

    rule.onNodeWithTag("field_start").assertIsDisplayed()
    rule.onNodeWithTag("field_destination").assertIsDisplayed()
    rule.onAllNodesWithTag("route_summary").assertCountEquals(0)
  }

  @Test
  fun summaryShowsTheSavedRouteAndReopensTheFormWithItsValues() {
    setHost(state(from = longFrom, to = longTo, result = ConnectionsResult()))

    rule.onNodeWithTag("route_summary").assertIsDisplayed()
    // Eine einzige Schaltflaeche: Start, Ziel und Chevron sind ein Klickziel.
    rule.onAllNodes(hasClickAction()).assertCountEquals(1)
    rule.onNodeWithText(longFrom.displayName).assertIsDisplayed()
    rule.onNodeWithText(longTo.displayName).assertIsDisplayed()

    rule.onNodeWithTag("route_summary").performClick()

    rule.onNodeWithTag("field_start").assertTextContains(longFrom.displayName)
    rule.onNodeWithTag("field_destination").assertTextContains(longTo.displayName)
  }

  // --- Fokus, Tippen, Vorschlaege ------------------------------------------

  @Test
  fun focusingAFieldStartsNoSearch() {
    var queries = 0
    var focused: StopField? = null
    setSearch(
      state(),
      onQueryChange = { _, _ -> queries += 1 },
      onFieldFocused = { focused = it },
    )

    rule.onNodeWithTag("field_start").performClick()
    rule.waitForIdle()

    rule.onNodeWithTag("field_start").assertIsFocused()
    assertEquals(StopField.START, focused)
    assertEquals(0, queries)
    rule.onAllNodesWithTag("suggestions_start").assertCountEquals(0)
    rule.onAllNodesWithTag("suggestions_destination").assertCountEquals(0)
  }

  @Test
  fun typingReportsTheFocusedFieldAndTheText() {
    val changes = mutableListOf<Pair<StopField, String>>()
    var focused: StopField? = null
    setSearch(
      state(from = bozen),
      onQueryChange = { field, value -> changes += field to value },
      onFieldFocused = { focused = it },
    )

    rule.onNodeWithTag("field_destination").performTextInput("Bo")
    rule.waitForIdle()

    assertEquals(StopField.DESTINATION, changes.last().first)
    assertEquals("Bo", changes.last().second)
    assertEquals(StopField.DESTINATION, focused)
    // Der Fokus allein oeffnet keine leere Liste.
    rule.onAllNodesWithTag("suggestions_destination").assertCountEquals(0)
  }

  @Test
  fun twoCharactersShowAHintButNoSuggestionList() {
    setSearch(state(activeField = StopField.START, draft = "Bo"))

    rule.onNodeWithText("At least 3 characters").assertIsDisplayed()
    rule.onAllNodesWithTag("suggestions_start").assertCountEquals(0)
  }

  @Test
  fun emptyDraftShowsNoHintAndNoList() {
    setSearch(state(activeField = StopField.START, draft = ""))

    rule.onNodeWithText("At least 3 characters").assertDoesNotExist()
    rule.onNodeWithText("No stop found").assertDoesNotExist()
    rule.onAllNodesWithTag("suggestions_start").assertCountEquals(0)
  }

  @Test
  fun selectingAStartSuggestionReportsTheStartField() {
    val picked = mutableListOf<Pair<StopField, Stop>>()
    setSearch(
      state(activeField = StopField.START, draft = "Bozen", suggestions = listOf(bozen, meran)),
      onStopSelected = { field, stop -> picked += field to stop },
    )

    rule.onNodeWithText(bozen.displayName).performClick()

    assertEquals(listOf(StopField.START to bozen), picked)
  }

  @Test
  fun selectingADestinationSuggestionReportsTheDestinationField() {
    val picked = mutableListOf<Pair<StopField, Stop>>()
    setSearch(
      state(activeField = StopField.DESTINATION, draft = "Mer", suggestions = listOf(meran)),
      onStopSelected = { field, stop -> picked += field to stop },
    )

    rule.onNodeWithText(meran.displayName).performClick()

    assertEquals(listOf(StopField.DESTINATION to meran), picked)
  }

  @Test
  fun loadingShowsTheSearchingHintWithoutAList() {
    setSearch(state(activeField = StopField.START, draft = "Boz", stopLoading = true))

    rule.onNodeWithText("Searching…").assertIsDisplayed()
    rule.onAllNodesWithTag("suggestions_start").assertCountEquals(0)
    rule.onNodeWithText("No stop found").assertDoesNotExist()
  }

  @Test
  fun finishedLookupWithoutHitsSaysSo() {
    setSearch(state(activeField = StopField.START, draft = "Boz", stopLoading = false))

    rule.onNodeWithText("No stop found").assertIsDisplayed()
    rule.onAllNodesWithTag("suggestions_start").assertCountEquals(0)
  }

  // --- Suche abschicken ----------------------------------------------------

  @Test
  fun submitWithoutBothStopsIsDisabled() {
    setSearch(state(from = bozen))

    rule.onNodeWithTag("search_submit").assertIsNotEnabled()
  }

  @Test
  fun submitWithBothStopsIsEnabled() {
    var submitted = 0
    setSearch(state(from = bozen, to = meran), onSubmit = { submitted += 1 })

    rule.onNodeWithTag("search_submit").assertIsEnabled().performClick()

    assertEquals(1, submitted)
  }

  @Test
  fun imeActionOnTheDestinationSubmits() {
    var submitted = 0
    setSearch(state(from = bozen, to = meran), onSubmit = { submitted += 1 })

    rule.onNodeWithTag("field_destination").performImeAction()

    assertEquals(1, submitted)
  }

  // --- Datum und Zeit ------------------------------------------------------

  @Test
  fun dateControlOpensTheMaterialDatePicker() {
    val changes = mutableListOf<Triple<LocalDate, LocalTime, Boolean>>()
    setSearch(state(from = bozen, to = meran), onDateTimeChange = { d, t, a -> changes += Triple(d, t, a) })

    rule.onNodeWithTag("search_date").performClick()
    rule.onNodeWithText("OK").assertIsDisplayed().performClick()

    assertEquals(listOf(Triple(date, time, false)), changes)
  }

  @Test
  fun timeControlOpensTheMaterialTimePicker() {
    val changes = mutableListOf<Triple<LocalDate, LocalTime, Boolean>>()
    setSearch(state(from = bozen, to = meran), onDateTimeChange = { d, t, a -> changes += Triple(d, t, a) })

    rule.onNodeWithTag("search_time").performClick()
    rule.onNodeWithText("OK").assertIsDisplayed().performClick()

    assertEquals(listOf(Triple(date, time, false)), changes)
  }

  @Test
  fun departureAndArrivalSwitchKeepsDateAndTime() {
    val changes = mutableListOf<Triple<LocalDate, LocalTime, Boolean>>()
    setSearch(state(from = bozen, to = meran), onDateTimeChange = { d, t, a -> changes += Triple(d, t, a) })

    rule.onNodeWithText("Arrival").performClick()

    assertEquals(listOf(Triple(date, time, true)), changes)
  }

  // --- Fehler und Ladezustand ----------------------------------------------

  @Test
  fun errorTextAndLoadingAreRenderedFromTheSameState() {
    setSearch(state(connectionLoading = true, error = TimetableError(TimetableErrorKind.UNEXPECTED)))

    rule.onNodeWithTag("search_error").assertIsDisplayed()
    rule.onNodeWithText("Unexpected error.").assertIsDisplayed()
    rule.onNodeWithTag("search_loading").assertIsDisplayed()
  }

  @Test
  fun stopLookupErrorAppearsInsideTheActiveField() {
    setSearch(state(activeField = StopField.START, draft = "Boz", error = TimetableError(TimetableErrorKind.UNAVAILABLE)))

    rule.onNodeWithText("The timetable server cannot be reached.").assertIsDisplayed()
    rule.onAllNodesWithTag("search_error").assertCountEquals(0)
  }

  @Test
  @Config(qualifiers = "it")
  fun italianSearchErrorUsesTheItalianCatalog() {
    setSearch(state(from = longFrom, to = longTo, error = TimetableError(TimetableErrorKind.BAD_REQUEST)))

    rule.onNodeWithText("Richiesta non valida").assertIsDisplayed()
  }

  // --- Grosse Schrift und lange Namen --------------------------------------

  @Test
  @Config(qualifiers = "w360dp-h360dp-420dpi")
  fun longItalianNamesAtFontScale15KeepTheSubmitReachable() {
    rule.setContent {
      val density = LocalDensity.current
      CompositionLocalProvider(LocalDensity provides Density(density.density, fontScale = 1.5f)) {
        FahrplanTheme(darkTheme = false) {
          SearchScreen(
            state = state(from = longFrom, to = longTo),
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
    }

    rule.onNodeWithTag("search_screen").assert(hasScrollAction())
    rule.onNodeWithTag("search_submit").performScrollTo().assertIsEnabled().assertIsDisplayed()
    rule.onNodeWithText("Show connections").assertIsDisplayed()
  }

  @Test
  fun backStaysAvailable() {
    var backs = 0
    setSearch(state(), onBack = { backs += 1 })

    rule.onNodeWithTag("search_back").assertIsDisplayed().performClick()

    assertEquals(1, backs)
  }

  // --- Helfer --------------------------------------------------------------

  private fun state(
    from: Stop? = null,
    to: Stop? = null,
    activeField: StopField? = null,
    draft: String = "",
    suggestions: List<Stop> = emptyList(),
    stopLoading: Boolean = false,
    connectionLoading: Boolean = false,
    result: ConnectionsResult? = null,
    error: TimetableError? = null,
    arrival: Boolean = false,
  ) =
    TimetableUiState(
      form = SearchFormState(from = from, to = to, date = date, time = time, arrival = arrival),
      activeField = activeField,
      draftQuery = draft,
      suggestions = suggestions,
      stopLoading = stopLoading,
      connectionLoading = connectionLoading,
      result = result,
      error = error,
    )

  private fun setSearch(
    state: TimetableUiState,
    onQueryChange: (StopField, String) -> Unit = { _, _ -> },
    onFieldFocused: (StopField) -> Unit = {},
    onFieldBlurred: (StopField) -> Unit = {},
    onStopSelected: (StopField, Stop) -> Unit = { _, _ -> },
    onDateTimeChange: (LocalDate, LocalTime, Boolean) -> Unit = { _, _, _ -> },
    onSubmit: () -> Unit = {},
    onBack: () -> Unit = {},
  ) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        SearchScreen(
          state = state,
          onQueryChange = onQueryChange,
          onFieldFocused = onFieldFocused,
          onFieldBlurred = onFieldBlurred,
          onStopSelected = onStopSelected,
          onDateTimeChange = onDateTimeChange,
          onSubmit = onSubmit,
          onBack = onBack,
        )
      }
    }
  }

  /**
   * Der Rahmen, den Task 7 verdrahtet: ohne Ergebnis die geoeffnete Suche, mit
   * Ergebnis die kompakte Routenzeile, die die Maske wieder aufklappt.
   */
  private fun setHost(state: TimetableUiState) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        var open by remember { mutableStateOf(state.result == null) }
        val from = state.form.from
        val to = state.form.to
        if (!open && from != null && to != null) {
          RouteSummaryCard(from = from, to = to, onOpenSearch = { open = true })
        } else {
          SearchScreen(
            state = state,
            onQueryChange = { _, _ -> },
            onFieldFocused = {},
            onFieldBlurred = {},
            onStopSelected = { _, _ -> },
            onDateTimeChange = { _, _, _ -> },
            onSubmit = {},
            onBack = { open = false },
          )
        }
      }
    }
  }
}

/**
 * Die fuenf Fehlertexte kommen aus `strings.xml`, nicht aus einer dritten
 * Kopie im Code. Geprueft wird jede Sprache einzeln, weil eine
 * Sprachumstellung genau das ist, was der Katalog leisten muss.
 */
@RunWith(AndroidJUnit4::class)
class TimetableErrorTextTest {

  @get:Rule val rule = createComposeRule()

  @Test
  @Config(qualifiers = "en")
  fun englishTexts() {
    renderAll()

    rule.onNodeWithTag("error_TIMEOUT").assertTextEquals("The timetable server is not responding.")
    rule.onNodeWithTag("error_UNAVAILABLE").assertTextEquals("The timetable server cannot be reached.")
    rule.onNodeWithTag("error_REJECTED").assertTextEquals("The timetable server rejected the request.")
    rule.onNodeWithTag("error_BAD_REQUEST").assertTextEquals("Invalid request")
    rule.onNodeWithTag("error_UNEXPECTED").assertTextEquals("Unexpected error.")
  }

  @Test
  @Config(qualifiers = "de")
  fun germanTexts() {
    renderAll()

    rule.onNodeWithTag("error_TIMEOUT").assertTextEquals("Der Fahrplan-Server antwortet nicht.")
    rule.onNodeWithTag("error_UNAVAILABLE").assertTextEquals("Der Fahrplan-Server ist nicht erreichbar.")
    rule.onNodeWithTag("error_REJECTED").assertTextEquals("Der Fahrplan-Server hat die Anfrage abgelehnt.")
    rule.onNodeWithTag("error_BAD_REQUEST").assertTextEquals("Ungültige Anfrage")
    rule.onNodeWithTag("error_UNEXPECTED").assertTextEquals("Unerwarteter Fehler.")
  }

  @Test
  @Config(qualifiers = "it")
  fun italianTexts() {
    renderAll()

    rule.onNodeWithTag("error_TIMEOUT").assertTextEquals("Il server dell'orario non risponde.")
    rule.onNodeWithTag("error_UNAVAILABLE").assertTextEquals("Il server dell'orario non è raggiungibile.")
    rule.onNodeWithTag("error_REJECTED").assertTextEquals("Il server dell'orario ha rifiutato la richiesta.")
    rule.onNodeWithTag("error_BAD_REQUEST").assertTextEquals("Richiesta non valida")
    rule.onNodeWithTag("error_UNEXPECTED").assertTextEquals("Errore imprevisto.")
  }

  @Test
  @Config(qualifiers = "de")
  fun safeServerMessageWinsOverTheFallback() {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        Text(TimetableError(TimetableErrorKind.TIMEOUT, "Der Server meldet sich spaeter.").text())
      }
    }

    rule.onNodeWithText("Der Server meldet sich spaeter.").assertIsDisplayed()
    rule.onNodeWithText("Der Fahrplan-Server antwortet nicht.").assertDoesNotExist()
  }

  private fun renderAll() {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        Column {
          TimetableErrorKind.entries.forEach { kind ->
            Text(
              text = TimetableError(kind).text(),
              modifier = Modifier.testTag("error_${kind.name}"),
            )
          }
        }
      }
    }
  }
}
