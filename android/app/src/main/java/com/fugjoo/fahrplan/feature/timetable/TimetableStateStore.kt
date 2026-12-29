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
 * Gespeichert werden **nur Eingaben**: Formular, Entwurf, Auswahl, Blattstufe
 * und die Tatsache, dass eine Suche abgeschickt wurde. Die Netz-Antwort bleibt
 * draussen — sie ist gross, nach einem Prozessneustart veraltet und waere ein
 * zweiter Wahrheitsstand neben der naechsten Suche.
 *
 * Die **Auswahl wird roh wiederhergestellt**, nicht gegen ein Ergebnis
 * geprueft: nach einem Prozessneustart gibt es noch keines. Erst wenn die
 * nachgeladene Antwort da ist, entscheidet das ViewModel, ob der Index noch
 * existiert. So bleibt die offene Detail-Route waehrend des Nachladens stehen,
 * statt auf eine Liste zurueckzufallen.
 */
class TimetableStateStore(private val handle: SavedStateHandle) {

  /**
   * Was die Wiederherstellung ergeben hat und was noch fehlt.
   *
   * [reloadSearch] ist genau dann `true`, wenn vor dem Neustart eine Suche
   * abgeschickt wurde (Ergebnis vorhanden, Suche unterwegs oder ein Detail
   * offen) und das Formular noch beide Haltestellen hat. Ein Formular, das
   * nie abgeschickt wurde, und eine gescheiterte Suche laden nicht von selbst
   * nach; sie wuerden eine Anfrage wiederholen, die niemand gestellt hat.
   */
  data class Restored(val state: TimetableUiState, val reloadSearch: Boolean)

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
        searchRequested =
          state.searchGeneration > 0 ||
            state.connectionLoading ||
            state.result != null ||
            state.selectedConnection != null,
      )
    handle[KEY] = json.encodeToString(Snapshot.serializer(), snapshot)
  }

  /**
   * Legt den gespeicherten Zustand ueber [state]. Ohne (lesbaren) Eintrag
   * bleibt [state] unveraendert; kaputtes JSON wird verworfen, nicht repariert.
   */
  fun restore(state: TimetableUiState): Restored {
    val snapshot = read() ?: return Restored(state, reloadSearch = false)

    val date = snapshot.date.toLocalDateOrNull() ?: state.form.date
    val time = snapshot.time.toLocalTimeOrNull() ?: state.form.time
    val activeField = StopField.entries.firstOrNull { it.name == snapshot.activeField }
    val sheetSnap = SheetSnap.entries.firstOrNull { it.name == snapshot.sheetSnap } ?: SheetSnap.PEEK

    val restored =
      state.copy(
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
        // Roh: die Antwort fehlt nach dem Neustart (siehe Klassen-KDoc).
        selectedConnection = snapshot.selectedConnection,
        sheetSnap = sheetSnap,
      )

    val reload =
      snapshot.searchRequested && restored.form.from != null && restored.form.to != null
    return Restored(restored, reloadSearch = reload)
  }

  private fun read(): Snapshot? {
    val raw = handle.get<String>(KEY) ?: return null
    return runCatching { json.decodeFromString(Snapshot.serializer(), raw) }.getOrNull()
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
    /** Vor dem Speichern wurde eine Suche abgeschickt (Ergebnis oder unterwegs). */
    val searchRequested: Boolean = false,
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
