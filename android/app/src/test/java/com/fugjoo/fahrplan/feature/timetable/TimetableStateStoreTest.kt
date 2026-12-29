package com.fugjoo.fahrplan.feature.timetable

import androidx.lifecycle.SavedStateHandle
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.Stop
import java.time.LocalDate
import java.time.LocalTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Der gespeicherte Zustand des Prototyps.
 *
 * Gespeichert werden nur Eingaben: Formular, Entwurf, Auswahl, Blattstufe und
 * die Tatsache, dass eine Suche abgeschickt wurde — als JSON in einem
 * `SavedStateHandle`. Die Netz-Antwort bleibt draussen: sie ist gross, nach
 * einem Prozessneustart veraltet und waere ein zweiter Wahrheitsstand neben
 * der naechsten Suche.
 *
 * Die Auswahl wird **roh** wiederhergestellt, weil es nach dem Neustart noch
 * kein Ergebnis gibt; das ViewModel prueft den Index erst gegen die
 * nachgeladene Antwort. Der Store merkt sich ausserdem, ob eine Suche
 * nachgeladen werden muss — ein nie abgeschicktes Formular und eine
 * gescheiterte Suche laden nicht von selbst.
 */
class TimetableStateStoreTest {

  private val bozen = Stop(id = "1", name = "Bozen", fullName = "Bozen, Bahnhof Bozen")
  private val meran = Stop(id = "2", name = "Meran", fullName = "Meran, Bahnhof Meran")
  private val date = LocalDate.of(2026, 12, 29)
  private val time = LocalTime.of(11, 30)

  // --- Was gespeichert wird ------------------------------------------------

  @Test
  fun inputsAndSheetLevelAreStoredAsJson() {
    val handle = SavedStateHandle()
    val store = TimetableStateStore(handle)
    val state =
      state(
        from = bozen,
        to = meran,
        selected = 1,
        sheetSnap = SheetSnap.FULL,
        activeField = StopField.DESTINATION,
        draftQuery = "Mer",
      )

    store.save(state)

    val json = handle.get<String>(TimetableStateStore.KEY)
    assertTrue("JSON erwartet: $json", json != null && json.trimStart().startsWith("{"))
    assertTrue(json!!.contains("\"from\""))
    assertTrue(json.contains("\"to\""))
    assertTrue(json.contains("\"draftQuery\":\"Mer\""))
    assertTrue(json.contains("\"selectedConnection\":1"))
    assertTrue(json.contains("\"sheetSnap\":\"FULL\""))
  }

  @Test
  fun theNetworkResponseIsNotStored() {
    val handle = SavedStateHandle()
    val store = TimetableStateStore(handle)

    store.save(state(connections = 3, selected = 2, generation = 1))

    val json = handle.get<String>(TimetableStateStore.KEY).orEmpty()
    assertFalse("Die Antwort gehoert nicht in den Zustand: $json", json.contains("connections"))
    assertFalse(json.contains("duration"))
    assertFalse(json.contains("legs"))
    assertFalse(json.contains("suggestions"))
  }

  @Test
  fun suggestionsAreNotStored() {
    val handle = SavedStateHandle()
    val store = TimetableStateStore(handle)

    store.save(state().copy(suggestions = listOf(bozen, meran), stopLoading = true))

    val json = handle.get<String>(TimetableStateStore.KEY).orEmpty()
    assertFalse(json.contains("suggestions"))
    assertFalse(json.contains("stopLoading"))
    assertFalse(json.contains("reloadPending"))
  }

  // --- Wiederherstellen ----------------------------------------------------

  @Test
  fun inputsAndSheetLevelComeBack() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle)
      .save(
        state(
          from = bozen,
          to = meran,
          date = LocalDate.of(2026, 12, 30),
          time = LocalTime.of(7, 5),
          arrival = true,
          selected = 0,
          sheetSnap = SheetSnap.FULL,
          activeField = StopField.START,
          draftQuery = "Boz",
        )
      )

    val restored = TimetableStateStore(handle).restore(state(from = null, to = null)).state

    assertEquals(bozen, restored.form.from)
    assertEquals(meran, restored.form.to)
    assertEquals(LocalDate.of(2026, 12, 30), restored.form.date)
    assertEquals(LocalTime.of(7, 5), restored.form.time)
    assertTrue(restored.form.arrival)
    assertEquals(SheetSnap.FULL, restored.sheetSnap)
    assertEquals(StopField.START, restored.activeField)
    assertEquals("Boz", restored.draftQuery)
  }

  @Test
  fun resultsAndSuggestionsStayEmptyAfterRestore() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle).save(state(connections = 3, selected = 1, generation = 1))

    val restored = TimetableStateStore(handle).restore(state(from = null, to = null)).state

    assertNull(restored.result)
    assertTrue(restored.suggestions.isEmpty())
    assertFalse(restored.connectionLoading)
    assertFalse(restored.stopLoading)
    assertNull(restored.error)
    assertFalse(restored.reloadPending)
  }

  @Test
  fun theSelectionIsRestoredWithoutAnAnswer() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle).save(state(connections = 3, selected = 2, generation = 1))

    // Nach einem Prozessneustart gibt es keine Antwort — die Auswahl trotzdem.
    val restored = TimetableStateStore(handle).restore(state(from = null, to = null)).state

    assertEquals(2, restored.selectedConnection)
    assertNull(restored.result)
  }

  // --- Nachladen -----------------------------------------------------------

  @Test
  fun aFinishedSearchRequestsAReload() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle).save(state(connections = 3, generation = 1))

    assertTrue(TimetableStateStore(handle).restore(state(from = null, to = null)).reloadSearch)
  }

  @Test
  fun aRunningSearchRequestsAReload() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle).save(state(loading = true))

    assertTrue(TimetableStateStore(handle).restore(state(from = null, to = null)).reloadSearch)
  }

  @Test
  fun anOpenDetailRequestsAReload() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle).save(state(connections = 3, selected = 1, generation = 1))

    val restored = TimetableStateStore(handle).restore(state(from = null, to = null))

    assertEquals(1, restored.state.selectedConnection)
    assertTrue(restored.reloadSearch)
  }

  @Test
  fun aFormThatWasNeverSubmittedDoesNotRequestAReload() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle).save(state())

    assertFalse(TimetableStateStore(handle).restore(state()).reloadSearch)
  }

  @Test
  fun aFailedSearchDoesNotRequestAReload() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle)
      .save(state(error = TimetableError(TimetableErrorKind.TIMEOUT)))

    assertFalse(TimetableStateStore(handle).restore(state()).reloadSearch)
  }

  @Test
  fun aFormWithoutBothStopsDoesNotRequestAReload() {
    val handle = SavedStateHandle()
    TimetableStateStore(handle).save(state(to = null, connections = 3, generation = 1))

    assertFalse(TimetableStateStore(handle).restore(state()).reloadSearch)
  }

  @Test
  fun corruptJsonLeavesTheStateUntouched() {
    val handle = SavedStateHandle()
    handle[TimetableStateStore.KEY] = "{kaputt"

    val before = state(from = bozen, to = meran)
    val restored = TimetableStateStore(handle).restore(before)

    assertEquals(before, restored.state)
    assertFalse(restored.reloadSearch)
  }

  @Test
  fun anUnknownSheetLevelFallsBackToPeek() {
    val handle = SavedStateHandle()
    handle[TimetableStateStore.KEY] =
      """{"date":"2026-12-29","time":"11:30","arrival":false,"sheetSnap":"HALF"}"""

    val restored = TimetableStateStore(handle).restore(state()).state

    assertEquals(SheetSnap.PEEK, restored.sheetSnap)
  }

  // --- Helfer ---------------------------------------------------------------

  private fun state(
    from: Stop? = bozen,
    to: Stop? = meran,
    date: LocalDate = this.date,
    time: LocalTime = this.time,
    arrival: Boolean = false,
    connections: Int = 0,
    selected: Int? = null,
    sheetSnap: SheetSnap = SheetSnap.PEEK,
    activeField: StopField? = null,
    draftQuery: String = "",
    generation: Int = 0,
    loading: Boolean = false,
    error: TimetableError? = null,
  ) =
    TimetableUiState(
      form = SearchFormState(from = from, to = to, date = date, time = time, arrival = arrival),
      activeField = activeField,
      draftQuery = draftQuery,
      connectionLoading = loading,
      result =
        if (connections > 0) {
          ConnectionsResult(connections = (0 until connections).map(::connection))
        } else {
          null
        },
      selectedConnection = selected,
      sheetSnap = sheetSnap,
      searchGeneration = generation,
      error = error,
    )

  private fun connection(index: Int) =
    Connection(
      depart = "11:3$index",
      arrive = "12:1$index",
      duration = "00:39",
      interchange = 0,
    )
}
