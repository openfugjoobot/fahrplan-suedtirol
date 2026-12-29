package com.fugjoo.fahrplan.feature.timetable

import androidx.lifecycle.SavedStateHandle
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.domain.model.StopKind
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeParseException
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * Der Zustand des Prototyps als JSON im `SavedStateHandle`.
 *
 * Gespeichert werden **nur Eingaben**: Formular, Entwurf, Auswahl und
 * Blattstufe. Die Netz-Antwort bleibt draussen — sie ist gross, nach einem
 * Prozessneustart veraltet und waere ein zweiter Wahrheitsstand neben der
 * naechsten Suche. Vorschlaege, Lade- und Fehlerzustaende sind ebenfalls
 * fluechtig; sie gehoeren zu einer Anfrage, die es nicht mehr gibt.
 *
 * Der Auswahlindex wird beim Wiederherstellen gegen das **vorhandene**
 * Ergebnis geprueft. Ein Index ohne Ergebnis (nach einem Prozessneustart) oder
 * hinter dem Ende einer kuerzeren Antwort wird verworfen, statt auf eine
 * andere Verbindung zu zeigen.
 */
class TimetableStateStore(private val handle: SavedStateHandle) {

  /** Schreibt den Zustand; Fehler beim Serialisieren duerfen die UI nie treffen. */
  fun save(state: TimetableUiState) {
    val snapshot =
      Snapshot(
        from = state.form.from?.toSnapshot(),
        to = state.form.to?.toSnapshot(),
        date = state.form.date.toString(),
        time = state.form.time.toString(),
        arrival = state.form.arrival,
        activeField = state.activeField?.name,
        draftQuery = state.draftQuery,
        selectedConnection = state.selectedConnection,
        sheetSnap = state.sheetSnap.name,
      )
    handle[KEY] = json.encodeToString(Snapshot.serializer(), snapshot)
  }

  /**
   * Legt den gespeicherten Zustand ueber [state]. Ohne (lesbaren) Eintrag
   * bleibt [state] unveraendert; kaputtes JSON wird verworfen, nicht repariert.
   */
  fun restore(state: TimetableUiState): TimetableUiState {
    val raw = handle.get<String>(KEY) ?: return state
    val snapshot =
      runCatching { json.decodeFromString(Snapshot.serializer(), raw) }.getOrNull() ?: return state

    val date = snapshot.date.toLocalDateOrNull() ?: state.form.date
    val time = snapshot.time.toLocalTimeOrNull() ?: state.form.time
    val activeField = StopField.entries.firstOrNull { it.name == snapshot.activeField }
    val sheetSnap = SheetSnap.entries.firstOrNull { it.name == snapshot.sheetSnap } ?: SheetSnap.PEEK

    return state.copy(
      form =
        SearchFormState(
          // Kein Rueckfall auf den Basis-Zustand: ein bewusst geleertes Feld
          // bleibt leer, statt den alten Halt wiederzubeleben.
          from = snapshot.from?.toStop(),
          to = snapshot.to?.toStop(),
          date = date,
          time = time,
          arrival = snapshot.arrival,
        ),
      activeField = activeField,
      draftQuery = snapshot.draftQuery,
      selectedConnection = validSelection(snapshot.selectedConnection, state),
      sheetSnap = sheetSnap,
    )
  }

  /** Nur ein Index, den das vorhandene Ergebnis wirklich hat. */
  private fun validSelection(index: Int?, state: TimetableUiState): Int? {
    if (index == null) return null
    val connections = state.result?.connections ?: return null
    return index.takeIf { it in connections.indices }
  }

  /**
   * Die gespeicherte Form. Eigene Typen statt `@Serializable` auf den
   * Domain-Modellen: die Domäne bleibt frei von Serialisierungsdetails, und
   * `StopKind` reist als Wire-Wert.
   */
  @Serializable
  private data class Snapshot(
    val from: StopSnapshot? = null,
    val to: StopSnapshot? = null,
    val date: String,
    val time: String,
    val arrival: Boolean,
    val activeField: String? = null,
    val draftQuery: String = "",
    val selectedConnection: Int? = null,
    val sheetSnap: String = SheetSnap.PEEK.name,
  )

  @Serializable
  private data class StopSnapshot(
    val id: String,
    val name: String,
    val fullName: String? = null,
    val place: String? = null,
    val coords: String? = null,
    val modes: String? = null,
    val kind: String? = null,
    val quality: Double? = null,
  )

  private fun Stop.toSnapshot() =
    StopSnapshot(
      id = id,
      name = name,
      fullName = fullName,
      place = place,
      coords = coords,
      modes = modes,
      kind = kind.wireValue,
      quality = quality,
    )

  private fun StopSnapshot.toStop() =
    Stop(
      id = id,
      name = name,
      fullName = fullName,
      place = place,
      coords = coords,
      modes = modes,
      kind = StopKind.fromWire(kind),
      quality = quality,
    )

  companion object {
    /** Ein Vertrag wie die `fahrplan:*`-Keys im Web: nicht ohne Migration umbenennen. */
    const val KEY = "fahrplan:timetable_state"

    private val json = Json { ignoreUnknownKeys = true }

    private fun String.toLocalDateOrNull(): LocalDate? =
      try {
        LocalDate.parse(this)
      } catch (_: DateTimeParseException) {
        null
      }

    private fun String.toLocalTimeOrNull(): LocalTime? =
      try {
        LocalTime.parse(this)
      } catch (_: DateTimeParseException) {
        null
      }
  }
}
