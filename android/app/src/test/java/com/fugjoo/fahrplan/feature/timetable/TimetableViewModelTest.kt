package com.fugjoo.fahrplan.feature.timetable

import androidx.lifecycle.SavedStateHandle
import com.fugjoo.fahrplan.domain.TimetableException
import com.fugjoo.fahrplan.domain.TimetableRepository
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.AppLocaleProvider
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.domain.time.FahrplanClock
import com.fugjoo.fahrplan.domain.time.SystemFahrplanClock
import java.time.Duration
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description

/**
 * Die Suchzustands-Regeln des vertikalen Prototyps.
 *
 * Kein Test spricht mit dem echten EFA oder der Produktion: das Repository ist
 * ein Fake, die Zeit kommt aus `kotlinx-coroutines-test`.
 *
 * Geprueft werden die Regeln, die die UI nicht selbst halten kann: die
 * Drei-Zeichen-Untergrenze, genau 300 ms Debounce, Abbruch und Veraltung von
 * Vorschlaegen, die Anfrage mit `stop.id`, das Sperren paralleler identischer
 * Suchen sowie die atomaren Lade-, Fehler- und Ergebniszustaende.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class TimetableViewModelTest {

  @get:Rule val mainDispatcherRule = MainDispatcherRule()

  private val start = Stop(id = "start-id", name = "Bozen, Busbahnhof", fullName = "Bozen, Busbahnhof")
  private val destination = Stop(id = "dest-id", name = "Meran, Therme", fullName = "Meran, Therme")

  // --- Uhr ------------------------------------------------------------------

  @Test
  fun initialFormUsesTheRomeWallClock() {
    // 23:30 UTC ist in Rom schon der naechste Tag, 00:30.
    val viewModel = viewModel(FakeTimetableRepository(), clock = FixedClock("2026-12-29T23:30:00Z"))

    assertEquals(LocalDate.of(2026, 12, 30), viewModel.uiState.value.form.date)
    assertEquals(LocalTime.of(0, 30), viewModel.uiState.value.form.time)
    assertFalse(viewModel.uiState.value.form.arrival)
  }

  @Test
  fun initialFormDropsSecondsToTheMinute() {
    val viewModel = viewModel(FakeTimetableRepository(), clock = FixedClock("2026-12-29T08:15:47Z"))

    assertEquals(LocalTime.of(9, 15), viewModel.uiState.value.form.time)
  }

  @Test
  fun systemClockUsesTheRomeZoneOnly() {
    val now = SystemFahrplanClock.now()
    val expected = ZonedDateTime.now(ZoneId.of("Europe/Rome"))

    assertEquals(ZoneId.of("Europe/Rome"), now.zone)
    assertTrue(Duration.between(now, expected).abs() < Duration.ofSeconds(5))
  }

  // --- Debounce und Mindestlaenge -------------------------------------------

  @Test
  fun queriesBelowThreeCharactersAreNotSent() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "Bo")
    tick(1_000)

    assertTrue(repository.stopQueries.isEmpty())
    assertFalse(viewModel.uiState.value.stopLoading)
    assertTrue(viewModel.uiState.value.suggestions.isEmpty())
    assertEquals("Bo", viewModel.uiState.value.draftQuery)
  }

  @Test
  fun trimmedShortQueriesAreNotSent() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "  Bo  ")
    tick(1_000)

    assertTrue(repository.stopQueries.isEmpty())
    assertFalse(viewModel.uiState.value.stopLoading)
  }

  @Test
  fun suggestionsAreRequestedAfterExactlyThreeHundredMilliseconds() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "Bozen")
    tick(299)

    assertTrue(repository.stopQueries.isEmpty())
    assertTrue(viewModel.uiState.value.stopLoading)

    tick(1)

    assertEquals(listOf("Bozen"), repository.stopQueries)
    assertFalse(viewModel.uiState.value.stopLoading)
    assertEquals(listOf("Bozen-id"), viewModel.uiState.value.suggestions.map { it.id })
  }

  @Test
  fun queriesAreTrimmedBeforeTheRequest() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "  Bozen  ")
    tick(300)

    assertEquals(listOf("Bozen"), repository.stopQueries)
    // Der Text im Feld bleibt, wie ihn der Nutzer getippt hat.
    assertEquals("  Bozen  ", viewModel.uiState.value.draftQuery)
  }

  @Test
  fun suggestionsUseTheLocaleOfTheViewModel() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository, locale = AppLocale.GERMAN)

    viewModel.updateQuery(StopField.START, "Bozen")
    tick(300)

    assertEquals(listOf(AppLocale.GERMAN), repository.stopLocales)
  }

  // --- Vorschlaege: Placeholder, Abbruch, Veraltung -------------------------

  @Test
  fun oldSuggestionsStayOnlyWhileRefetchingTheSameQuery() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "Bozen")
    tick(300)
    assertEquals(listOf("Bozen-id"), viewModel.uiState.value.suggestions.map { it.id })

    // Nur ein Leerzeichen mehr: dieselbe normalisierte Anfrage.
    viewModel.updateQuery(StopField.START, "Bozen ")

    assertEquals(listOf("Bozen-id"), viewModel.uiState.value.suggestions.map { it.id })
    assertTrue(viewModel.uiState.value.stopLoading)

    tick(300)

    assertEquals(listOf("Bozen-id"), viewModel.uiState.value.suggestions.map { it.id })
    assertFalse(viewModel.uiState.value.stopLoading)
    // Der Refetch ist wirklich passiert.
    assertEquals(listOf("Bozen", "Bozen"), repository.stopQueries)
  }

  @Test
  fun suggestionsAreClearedAsSoonAsTheQueryChanges() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "Bozen")
    tick(300)
    assertFalse(viewModel.uiState.value.suggestions.isEmpty())

    viewModel.updateQuery(StopField.START, "Bozen B")

    assertTrue(viewModel.uiState.value.suggestions.isEmpty())
    assertTrue(viewModel.uiState.value.stopLoading)
  }

  @Test
  fun staleSuggestionsCannotOverwriteCurrentQuery() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    // "boz" antwortet spaet und ueberlebt den Abbruch, wie eine schon
    // unterwegs befindliche Antwort es in einem echten Client tun kann.
    repository.stopDelayMs = { query -> if (query == "boz") 1_000L else 10L }
    repository.stopAnswersAfterCancellation = setOf("boz")
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "boz")
    tick(300)

    viewModel.updateQuery(StopField.START, "busbahnhof")
    // Andere Anfrage: die alten Treffer sind sofort weg.
    assertTrue(viewModel.uiState.value.suggestions.isEmpty())

    // Jetzt trifft die abgebrochene "boz"-Antwort ein. Sie darf weder die
    // Treffer setzen noch das Laden beenden.
    testScheduler.runCurrent()

    assertTrue(viewModel.uiState.value.suggestions.isEmpty())
    assertTrue(viewModel.uiState.value.stopLoading)

    tick(300)
    tick(20)

    assertEquals(listOf("busbahnhof-id"), viewModel.uiState.value.suggestions.map { it.id })
    assertFalse(viewModel.uiState.value.stopLoading)
    // Beweis, dass die veraltete Antwort wirklich eingetroffen ist.
    assertEquals(setOf("boz", "busbahnhof"), repository.completedStopQueries.toSet())
  }

  @Test
  fun cancelledSuggestionsPublishNothing() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.stopDelayMs = { 500L }
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "Bozen")
    tick(300)
    viewModel.selectStop(StopField.START, start)
    tick(1_000)

    assertTrue(viewModel.uiState.value.suggestions.isEmpty())
    assertFalse(viewModel.uiState.value.stopLoading)
    assertEquals(start, viewModel.uiState.value.form.from)
  }

  @Test
  fun stopLookupErrorsKeepNoUnreadableServerText() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.stopError = TimetableException(TimetableException.NETWORK, "Failed to connect to /10.0.2.2:443")
    val viewModel = viewModel(repository, locale = AppLocale.GERMAN)

    viewModel.updateQuery(StopField.START, "Bozen")
    tick(300)

    assertEquals(TimetableError(TimetableErrorKind.UNAVAILABLE), viewModel.uiState.value.error)
    assertTrue(viewModel.uiState.value.suggestions.isEmpty())
    assertFalse(viewModel.uiState.value.stopLoading)
  }

  // --- Auswahl der Felder ---------------------------------------------------

  @Test
  fun selectingAStopFillsTheFieldAndClosesTheSuggestions() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)

    viewModel.updateQuery(StopField.START, "Boz")
    tick(300)
    viewModel.selectStop(StopField.START, start)

    val state = viewModel.uiState.value
    assertEquals(start, state.form.from)
    assertNull(state.form.to)
    assertNull(state.activeField)
    assertEquals("", state.draftQuery)
    assertTrue(state.suggestions.isEmpty())
    assertFalse(state.stopLoading)
  }

  @Test
  fun editingAFieldClearsItsSelectedStop() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)
    viewModel.selectStop(StopField.START, start)
    viewModel.selectStop(StopField.DESTINATION, destination)

    viewModel.updateQuery(StopField.START, "Boz")

    val state = viewModel.uiState.value
    assertNull(state.form.from)
    assertEquals(destination, state.form.to)
    assertEquals(StopField.START, state.activeField)
  }

  @Test
  fun focusingAFieldKeepsItsSelectedStopVisible() {
    val viewModel = viewModel(FakeTimetableRepository())
    viewModel.selectStop(StopField.START, start)

    viewModel.focusField(StopField.START)

    val state = viewModel.uiState.value
    assertEquals(start, state.form.from)
    assertEquals(StopField.START, state.activeField)
    // Der Entwurf traegt den gespeicherten Namen, nicht einen leeren String:
    // das Feld zeigt nach dem Antippen denselben Wert, mit dem es sucht.
    assertEquals(start.displayName, state.draftQuery)
    assertTrue(state.suggestions.isEmpty())
    assertFalse(state.stopLoading)
  }

  @Test
  fun focusingAFieldDoesNotTouchTheOtherFields() {
    val viewModel = viewModel(FakeTimetableRepository())
    viewModel.selectStop(StopField.START, start)
    viewModel.selectStop(StopField.DESTINATION, destination)

    viewModel.focusField(StopField.DESTINATION)

    assertEquals(start, viewModel.uiState.value.form.from)
    assertEquals(destination, viewModel.uiState.value.form.to)
  }

  @Test
  fun typingAfterFocusingClearsTheSelection() {
    val viewModel = viewModel(FakeTimetableRepository())
    viewModel.selectStop(StopField.START, start)

    viewModel.focusField(StopField.START)
    viewModel.updateQuery(StopField.START, "Boz")

    assertNull(viewModel.uiState.value.form.from)
    assertEquals("Boz", viewModel.uiState.value.draftQuery)
  }

  @Test
  fun unchangedTextKeepsTheSelectionAndTypingThenClearingDropsIt() {
    val viewModel = viewModel(FakeTimetableRepository())
    viewModel.selectStop(StopField.START, start)
    viewModel.focusField(StopField.START)

    // Ein onChange mit exakt dem gespeicherten Namen ist keine Aenderung.
    viewModel.updateQuery(StopField.START, start.displayName)
    assertEquals(start, viewModel.uiState.value.form.from)

    viewModel.updateQuery(StopField.START, "Boz")
    assertNull(viewModel.uiState.value.form.from)

    // Leeren darf die alte Haltestelle nicht wiederbeleben.
    viewModel.updateQuery(StopField.START, "")
    assertNull(viewModel.uiState.value.form.from)
    assertEquals("", viewModel.uiState.value.draftQuery)
  }

  @Test
  fun leavingTheFieldWithoutTypingKeepsTheSelection() {
    val viewModel = viewModel(FakeTimetableRepository())
    viewModel.selectStop(StopField.START, start)

    viewModel.focusField(StopField.START)
    viewModel.blurField(StopField.START)

    val state = viewModel.uiState.value
    assertEquals(start, state.form.from)
    assertNull(state.activeField)
    assertEquals("", state.draftQuery)
  }

  @Test
  fun typingBeforeLeavingKeepsTheDraftOpen() {
    val viewModel = viewModel(FakeTimetableRepository())
    viewModel.selectStop(StopField.START, start)

    viewModel.focusField(StopField.START)
    viewModel.updateQuery(StopField.START, "Boz")
    viewModel.blurField(StopField.START)

    assertEquals(StopField.START, viewModel.uiState.value.activeField)
    assertEquals("Boz", viewModel.uiState.value.draftQuery)
  }

  @Test
  fun updateDateTimeChangesTheForm() {
    val viewModel = viewModel(FakeTimetableRepository())

    viewModel.updateDateTime(LocalDate.of(2026, 12, 31), LocalTime.of(18, 45), arrival = true)

    val form = viewModel.uiState.value.form
    assertEquals(LocalDate.of(2026, 12, 31), form.date)
    assertEquals(LocalTime.of(18, 45), form.time)
    assertTrue(form.arrival)
  }

  // --- Suche: Sperre, Anfrage, Ergebnis -------------------------------------

  @Test
  fun searchWithoutBothStopsSendsNoRequest() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)
    viewModel.selectStop(StopField.START, start)

    viewModel.search()
    advanceUntilIdle()

    assertTrue(repository.searchRequests.isEmpty())
    assertFalse(viewModel.uiState.value.connectionLoading)
    assertNull(viewModel.uiState.value.error)
  }

  @Test
  fun searchWithoutAnyStopSendsNoRequest() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository)

    viewModel.search()
    advanceUntilIdle()

    assertTrue(repository.searchRequests.isEmpty())
    assertFalse(viewModel.uiState.value.connectionLoading)
  }

  @Test
  fun searchUsesStopIdsAndTheFormValues() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    val viewModel = viewModel(repository, locale = AppLocale.GERMAN)
    viewModel.selectStop(StopField.START, start)
    viewModel.selectStop(StopField.DESTINATION, destination)
    viewModel.updateDateTime(LocalDate.of(2026, 12, 29), LocalTime.of(9, 5), arrival = true)

    viewModel.search()
    advanceUntilIdle()

    val request = repository.searchRequests.single()
    assertEquals("start-id", request.from.id)
    assertEquals("dest-id", request.to.id)
    assertEquals(LocalDate.of(2026, 12, 29), request.date)
    assertEquals(LocalTime.of(9, 5), request.time)
    assertTrue(request.arrival)
    assertEquals("20261229", request.dateParam)
    assertEquals("0905", request.timeParam)
    assertEquals(AppLocale.GERMAN, request.locale)
  }

  @Test
  fun successfulSearchShowsTheResultOnPeekSheet() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchResults = { ConnectionsResult(origin = it.from.name, connections = listOf(connection("A")) ) }
    val viewModel = viewModel(repository)
    viewModel.setSheetSnap(SheetSnap.FULL)
    viewModel.selectStop(StopField.START, start)
    viewModel.selectStop(StopField.DESTINATION, destination)

    viewModel.search()

    assertTrue(viewModel.uiState.value.connectionLoading)

    advanceUntilIdle()

    val state = viewModel.uiState.value
    assertEquals(listOf("A"), state.result?.connections?.map { it.duration })
    assertEquals(SheetSnap.PEEK, state.sheetSnap)
    assertFalse(state.connectionLoading)
    assertNull(state.error)
    assertNull(state.selectedConnection)
  }

  @Test
  fun identicalParallelSubmitsAreLocked() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchDelayMs = { 1_000L }
    val viewModel = viewModel(repository)
    viewModel.selectStop(StopField.START, start)
    viewModel.selectStop(StopField.DESTINATION, destination)

    viewModel.search()
    viewModel.search()
    advanceUntilIdle()

    assertEquals(1, repository.searchRequests.size)
  }

  @Test
  fun staleSearchResultIsIgnored() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchDelayMs = { request -> if (request.dateParam == "20261229") 1_000L else 10L }
    // Die erste Anfrage antwortet auch nach dem Abbruch — ihr Ergebnis darf
    // nicht mehr erscheinen.
    repository.searchAnswersAfterCancellation = setOf("20261229")
    repository.searchResults = { request -> ConnectionsResult(origin = request.dateParam) }
    val viewModel = viewModel(repository)
    viewModel.selectStop(StopField.START, start)
    viewModel.selectStop(StopField.DESTINATION, destination)
    viewModel.updateDateTime(LocalDate.of(2026, 12, 29), LocalTime.of(9, 5), arrival = false)

    viewModel.search()
    // Die erste Anfrage ist jetzt wirklich unterwegs.
    testScheduler.runCurrent()
    viewModel.updateDateTime(LocalDate.of(2026, 12, 30), LocalTime.of(9, 5), arrival = false)
    viewModel.search()

    // Jetzt trifft die abgebrochene Anfrage ein: kein Ergebnis, weiter laden.
    testScheduler.runCurrent()

    assertNull(viewModel.uiState.value.result)
    assertTrue(viewModel.uiState.value.connectionLoading)

    advanceUntilIdle()

    assertEquals("20261230", viewModel.uiState.value.result?.origin)
    // Die veraltete Antwort ist eingetroffen; das Ergebnis bleibt das neue.
    assertEquals(setOf("20261229", "20261230"), repository.completedSearchDates.toSet())
  }

  // --- Suche: Fehler --------------------------------------------------------

  @Test
  fun searchFailureKeepsTheLocalizedServerMessage() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchError = TimetableException("efa_timeout", "Der Fahrplan-Server antwortet nicht.")
    val viewModel = viewModel(repository, locale = AppLocale.GERMAN)
    selectBothStops(viewModel)

    viewModel.search()
    advanceUntilIdle()

    val state = viewModel.uiState.value
    assertEquals(
      TimetableError(TimetableErrorKind.TIMEOUT, "Der Fahrplan-Server antwortet nicht."),
      state.error,
    )
    assertNull(state.result)
    assertFalse(state.connectionLoading)
  }

  @Test
  fun searchFailureFallsBackWithoutTheTransportMessage() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchError = TimetableException(TimetableException.NETWORK, "Failed to connect to /10.0.2.2:443")
    val viewModel = viewModel(repository, locale = AppLocale.GERMAN)
    selectBothStops(viewModel)

    viewModel.search()
    advanceUntilIdle()

    assertEquals(TimetableError(TimetableErrorKind.UNAVAILABLE), viewModel.uiState.value.error)
  }

  @Test
  fun searchFailureWithoutMessageKeepsTheKindForTheUi() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchError = TimetableException("efa_unavailable")
    val viewModel = viewModel(repository)
    selectBothStops(viewModel)

    viewModel.search()
    advanceUntilIdle()

    assertEquals(TimetableError(TimetableErrorKind.UNAVAILABLE), viewModel.uiState.value.error)
  }

  @Test
  fun badRequestNeverShowsTheEnglishDeveloperMessage() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchError = TimetableException("bad_request", "query: String must contain at least 3 character(s)")
    val viewModel = viewModel(repository, locale = AppLocale.ITALIAN)
    selectBothStops(viewModel)

    viewModel.search()
    advanceUntilIdle()

    // Der Code ist bekannt, aber die Meldung ist Entwicklertext: die UI
    // formuliert selbst.
    assertEquals(TimetableError(TimetableErrorKind.BAD_REQUEST), viewModel.uiState.value.error)
  }

  @Test
  fun unreadableServerMessagesAreDropped() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchError = TimetableException("efa_rejected", "x".repeat(500))
    val viewModel = viewModel(repository, locale = AppLocale.ITALIAN)
    selectBothStops(viewModel)

    viewModel.search()
    advanceUntilIdle()

    assertEquals(TimetableError(TimetableErrorKind.REJECTED), viewModel.uiState.value.error)
  }

  @Test
  fun startingASearchClearsErrorAndSelectionAtomically() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchError = TimetableException("efa_timeout", "Der Fahrplan-Server antwortet nicht.")
    val viewModel = viewModel(repository, locale = AppLocale.GERMAN)
    selectBothStops(viewModel)
    viewModel.search()
    advanceUntilIdle()
    assertEquals(TimetableErrorKind.TIMEOUT, viewModel.uiState.value.error?.kind)

    repository.searchError = null
    repository.searchDelayMs = { 100L }
    repository.searchResults = { ConnectionsResult(origin = "ok") }
    viewModel.search()

    val during = viewModel.uiState.value
    assertTrue(during.connectionLoading)
    assertNull(during.error)
    assertNull(during.result)
    assertNull(during.selectedConnection)

    advanceUntilIdle()

    assertEquals("ok", viewModel.uiState.value.result?.origin)
    assertFalse(viewModel.uiState.value.connectionLoading)
  }

  @Test
  fun newSearchClearsTheSelectedConnection() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchResults = {
      ConnectionsResult(connections = listOf(connection("A"), connection("B")))
    }
    val viewModel = viewModel(repository)
    selectBothStops(viewModel)
    viewModel.search()
    advanceUntilIdle()
    viewModel.selectConnection(1)
    assertEquals(1, viewModel.uiState.value.selectedConnection)

    viewModel.updateDateTime(LocalDate.of(2026, 12, 30), LocalTime.of(9, 5), arrival = false)
    viewModel.search()

    assertNull(viewModel.uiState.value.selectedConnection)

    advanceUntilIdle()

    assertEquals(2, repository.searchRequests.size)
  }

  // --- Detail und Sheet -----------------------------------------------------

  @Test
  fun selectConnectionKeepsOnlyValidIndexes() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchResults = { ConnectionsResult(connections = listOf(connection("A"))) }
    val viewModel = viewModel(repository)
    selectBothStops(viewModel)
    viewModel.search()
    advanceUntilIdle()

    viewModel.selectConnection(0)
    assertEquals(0, viewModel.uiState.value.selectedConnection)

    viewModel.selectConnection(3)
    assertNull(viewModel.uiState.value.selectedConnection)
  }

  @Test
  fun closeDetailClearsTheSelection() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    repository.searchResults = { ConnectionsResult(connections = listOf(connection("A"))) }
    val viewModel = viewModel(repository)
    selectBothStops(viewModel)
    viewModel.search()
    advanceUntilIdle()
    viewModel.selectConnection(0)

    viewModel.closeDetail()

    assertNull(viewModel.uiState.value.selectedConnection)
  }

  @Test
  fun setSheetSnapUpdatesTheSheet() {
    val viewModel = viewModel(FakeTimetableRepository())

    viewModel.setSheetSnap(SheetSnap.FULL)
    assertEquals(SheetSnap.FULL, viewModel.uiState.value.sheetSnap)

    viewModel.setSheetSnap(SheetSnap.PEEK)
    assertEquals(SheetSnap.PEEK, viewModel.uiState.value.sheetSnap)
  }

  // --- Sprache je Anfrage ---------------------------------------------------

  @Test
  fun stopSuggestionsUseTheLanguageAtRequestTime() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    var language = AppLocale.GERMAN
    val viewModel =
      TimetableViewModel(
        repository = repository,
        clock = FixedClock("2026-12-29T08:00:00Z"),
        localeProvider = AppLocaleProvider { language },
      )

    viewModel.updateQuery(StopField.START, "Boz")
    advanceUntilIdle()

    language = AppLocale.ITALIAN
    viewModel.updateQuery(StopField.START, "Boz")
    advanceUntilIdle()

    assertEquals(listOf(AppLocale.GERMAN, AppLocale.ITALIAN), repository.stopLocales)
  }

  @Test
  fun searchesUseTheLanguageAtRequestTime() = runTest(mainDispatcherRule.dispatcher) {
    val repository = FakeTimetableRepository()
    var language = AppLocale.GERMAN
    val viewModel =
      TimetableViewModel(
        repository = repository,
        clock = FixedClock("2026-12-29T08:00:00Z"),
        localeProvider = AppLocaleProvider { language },
      )
    selectBothStops(viewModel)

    viewModel.search()
    advanceUntilIdle()

    language = AppLocale.ITALIAN
    viewModel.updateDateTime(LocalDate.of(2026, 12, 30), LocalTime.of(9, 5), arrival = false)
    viewModel.search()
    advanceUntilIdle()

    assertEquals(
      listOf(AppLocale.GERMAN, AppLocale.ITALIAN),
      repository.searchRequests.map { it.locale },
    )
  }

  // --- Prozessneustart --------------------------------------------------------

  @Test
  fun processRecreationRestoresInputsAndSheetLevel() {
    val handle = SavedStateHandle()
    val first = viewModel(FakeTimetableRepository(), savedStateHandle = handle)
    first.selectStop(StopField.START, start)
    first.selectStop(StopField.DESTINATION, destination)
    first.updateDateTime(LocalDate.of(2026, 12, 30), LocalTime.of(7, 5), arrival = true)
    first.setSheetSnap(SheetSnap.FULL)

    val second = viewModel(FakeTimetableRepository(), savedStateHandle = handle)

    assertEquals(start, second.uiState.value.form.from)
    assertEquals(destination, second.uiState.value.form.to)
    assertEquals(LocalDate.of(2026, 12, 30), second.uiState.value.form.date)
    assertEquals(LocalTime.of(7, 5), second.uiState.value.form.time)
    assertTrue(second.uiState.value.form.arrival)
    assertEquals(SheetSnap.FULL, second.uiState.value.sheetSnap)
  }

  @Test
  fun processDeathKeepsTheOpenDetailThroughOneReload() = runTest(mainDispatcherRule.dispatcher) {
    val handle = SavedStateHandle()
    val repository = FakeTimetableRepository()
    repository.searchResults = {
      ConnectionsResult(connections = listOf(connection("A"), connection("B"), connection("C")))
    }
    val first = viewModel(repository, savedStateHandle = handle)
    selectBothStops(first)
    first.search()
    advanceUntilIdle()
    first.selectConnection(1)
    first.setSheetSnap(SheetSnap.FULL)
    val requestsBefore = repository.searchRequests.size

    // Prozessneustart: neue Instanz, derselbe gespeicherte Zustand.
    val second = viewModel(repository, savedStateHandle = handle)

    // Waehrend des Nachladens bleibt die Auswahl stehen, sonst zeigte die
    // wiederhergestellte Detail-Route ins Leere.
    assertEquals(1, second.uiState.value.selectedConnection)
    assertTrue(second.uiState.value.reloadPending)

    advanceUntilIdle()

    assertEquals(requestsBefore + 1, repository.searchRequests.size)
    assertEquals(1, second.uiState.value.selectedConnection)
    assertEquals(SheetSnap.FULL, second.uiState.value.sheetSnap)
    assertFalse(second.uiState.value.reloadPending)
    assertNull(second.uiState.value.error)

    // Kein zweiter Abruf durch weitere Recomposition oder Zeit.
    advanceUntilIdle()
    assertEquals(requestsBefore + 1, repository.searchRequests.size)
  }

  @Test
  fun aReloadWithFewerResultsDropsTheRestoredSelection() = runTest(mainDispatcherRule.dispatcher) {
    val handle = SavedStateHandle()
    val repository = FakeTimetableRepository()
    repository.searchResults = {
      ConnectionsResult(connections = listOf(connection("A"), connection("B"), connection("C")))
    }
    val first = viewModel(repository, savedStateHandle = handle)
    selectBothStops(first)
    first.search()
    advanceUntilIdle()
    first.selectConnection(2)
    first.setSheetSnap(SheetSnap.FULL)
    val requestsBefore = repository.searchRequests.size

    repository.searchResults = { ConnectionsResult(connections = listOf(connection("A"))) }
    val second = viewModel(repository, savedStateHandle = handle)
    advanceUntilIdle()

    assertEquals(requestsBefore + 1, repository.searchRequests.size)
    assertNull("Index 2 gibt es nicht mehr", second.uiState.value.selectedConnection)
    assertEquals(SheetSnap.PEEK, second.uiState.value.sheetSnap)
    assertEquals(1, second.uiState.value.result?.connections?.size)
    assertFalse(second.uiState.value.reloadPending)
  }

  @Test
  fun aFailedReloadClearsTheSelectionAndPublishesTheError() = runTest(mainDispatcherRule.dispatcher) {
    val handle = SavedStateHandle()
    val repository = FakeTimetableRepository()
    repository.searchResults = {
      ConnectionsResult(connections = listOf(connection("A"), connection("B")))
    }
    val first = viewModel(repository, savedStateHandle = handle)
    selectBothStops(first)
    first.search()
    advanceUntilIdle()
    first.selectConnection(1)
    first.setSheetSnap(SheetSnap.FULL)
    val requestsBefore = repository.searchRequests.size

    repository.searchError = TimetableException("efa_timeout")
    val second = viewModel(repository, savedStateHandle = handle)
    advanceUntilIdle()

    assertEquals(requestsBefore + 1, repository.searchRequests.size)
    assertEquals(TimetableErrorKind.TIMEOUT, second.uiState.value.error?.kind)
    assertNull(second.uiState.value.result)
    assertNull(second.uiState.value.selectedConnection)
    assertEquals(SheetSnap.PEEK, second.uiState.value.sheetSnap)
    assertFalse(second.uiState.value.reloadPending)
  }

  @Test
  fun aRestoredDraftIsFetchedExactlyOnce() = runTest(mainDispatcherRule.dispatcher) {
    val handle = SavedStateHandle()
    val repository = FakeTimetableRepository()
    val first = viewModel(repository, savedStateHandle = handle)
    first.updateQuery(StopField.START, "Boz")
    advanceUntilIdle()
    assertEquals(1, repository.stopQueries.size)

    // Neue Instanz: der Entwurf wird wiederhergestellt und genau einmal
    // nachgeschlagen. Mit dem alten Init-Oder waere der Abruf verworfen worden.
    val second = viewModel(repository, savedStateHandle = handle)
    advanceUntilIdle()

    assertEquals(listOf("Boz", "Boz"), repository.stopQueries)
    assertEquals(1, second.uiState.value.suggestions.size)
    assertFalse(second.uiState.value.stopLoading)
    assertFalse(second.uiState.value.reloadPending)

    advanceUntilIdle()
    assertEquals(2, repository.stopQueries.size)
  }

  // --- Helfer ---------------------------------------------------------------

  private fun viewModel(
    repository: FakeTimetableRepository,
    clock: FahrplanClock = FixedClock("2026-12-29T08:00:00Z"),
    locale: AppLocale = AppLocale.DEFAULT,
    savedStateHandle: SavedStateHandle = SavedStateHandle(),
  ) =
    TimetableViewModel(
      repository = repository,
      clock = clock,
      locale = locale,
      savedStateHandle = savedStateHandle,
    )

  private fun selectBothStops(viewModel: TimetableViewModel) {
    viewModel.selectStop(StopField.START, start)
    viewModel.selectStop(StopField.DESTINATION, destination)
  }

  private fun TestScope.tick(millis: Long) {
    testScheduler.advanceTimeBy(millis)
    testScheduler.runCurrent()
  }

  private fun connection(duration: String) =
    Connection(duration = duration, interchange = 0, depart = "09:05", arrive = "09:45")
}

/** Eine feste Uhr, damit „heute“ und Mitternacht reproduzierbar sind. */
private class FixedClock(private val instant: String) : FahrplanClock {
  private val value = ZonedDateTime.parse(instant)

  override fun now(): ZonedDateTime = value
}

/**
 * Das Repository als Fake: es merkt sich jede Anfrage und kann Antworten
 * verzoegern, Fehler liefern oder einen Abbruch ueberleben. Ein echter
 * Netzzugriff findet nie statt.
 */
private class FakeTimetableRepository : TimetableRepository {

  val stopQueries = mutableListOf<String>()
  val stopLocales = mutableListOf<AppLocale>()
  val completedStopQueries = mutableListOf<String>()
  val searchRequests = mutableListOf<SearchRequest>()
  val completedSearchDates = mutableListOf<String>()

  var stopDelayMs: (String) -> Long = { 0L }
  var stopAnswersAfterCancellation: Set<String> = emptySet()
  var stopResults: (String) -> List<Stop> = { query -> listOf(Stop(id = "$query-id", name = query)) }
  var stopError: TimetableException? = null

  var searchDelayMs: (SearchRequest) -> Long = { 0L }
  var searchAnswersAfterCancellation: Set<String> = emptySet()
  var searchResults: (SearchRequest) -> ConnectionsResult = { ConnectionsResult(origin = it.from.name) }
  var searchError: TimetableException? = null

  override suspend fun findStops(query: String, locale: AppLocale): List<Stop> {
    stopQueries += query
    stopLocales += locale
    try {
      delay(stopDelayMs(query))
    } catch (error: CancellationException) {
      // Nur fuer den Veraltungs-Test: die Antwort trifft trotz Abbruch ein.
      if (query !in stopAnswersAfterCancellation) throw error
    }
    completedStopQueries += query
    stopError?.let { throw it }
    return stopResults(query)
  }

  override suspend fun searchConnections(request: SearchRequest): ConnectionsResult {
    searchRequests += request
    try {
      delay(searchDelayMs(request))
    } catch (error: CancellationException) {
      if (request.dateParam !in searchAnswersAfterCancellation) throw error
    }
    completedSearchDates += request.dateParam
    searchError?.let { throw it }
    return searchResults(request)
  }
}

/** `viewModelScope` braucht einen Main-Dispatcher; hier die Testuhr. */
@OptIn(ExperimentalCoroutinesApi::class)
class MainDispatcherRule(val dispatcher: TestDispatcher = StandardTestDispatcher()) : TestWatcher() {
  override fun starting(description: Description) {
    Dispatchers.setMain(dispatcher)
  }

  override fun finished(description: Description) {
    Dispatchers.resetMain()
  }
}
