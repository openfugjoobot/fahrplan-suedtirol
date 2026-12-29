package com.fugjoo.fahrplan.feature.timetable

import com.fugjoo.fahrplan.domain.TimetableException
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.Stop
import java.time.LocalDate
import java.time.LocalTime

/** Das Feld, das gerade Vorschlaege bekommt. */
enum class StopField { START, DESTINATION }

/** Die zwei Stufen des persistenten Blatts: Peek zeigt die Liste, Full das Detail. */
enum class SheetSnap { PEEK, FULL }

/**
 * Der Inhalt der Suchmaske.
 *
 * Datum und Zeit sind zonenlos und bedeuten Fahrplanzeit in `Europe/Rome`
 * (siehe `FahrplanClock`); gesetzt werden sie nur von der Uhr oder vom Nutzer.
 */
data class SearchFormState(
  val from: Stop? = null,
  val to: Stop? = null,
  val date: LocalDate,
  val time: LocalTime,
  /** `true` = Ankunft bis, `false` = Abfahrt ab. */
  val arrival: Boolean = false,
)

/**
 * Der eine Zustand des Prototyps. Alles, was die UI zeigt, steht hier — die UI
 * haelt keinen eigenen Zustand.
 *
 * [draftQuery] ist der Text im Feld, ungetrimmt; gesucht wird mit dem
 * getrimmten Wert. [suggestions] gehoert immer zu [activeField] und zur
 * aktuellen Anfrage; alte Treffer bleiben nur waehrend eines Refetchs derselben
 * normalisierten Anfrage stehen.
 */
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
  val error: TimetableError? = null,
  /**
   * Zaehlt erfolgreiche Suchen. Die Navigation haengt daran das Schliessen der
   * Suchseite und das Verwerfen eines offenen Details: eine **neue** Antwort
   * meint neue Verbindungen, auch wenn der Index zufaellig gueltig bleibt.
   *
   * Der Zaehler ist fluechtig wie die Antwort selbst — er wird nicht
   * gespeichert.
   */
  val searchGeneration: Int = 0,
  /**
   * Nach einem Prozessneustart laeuft die letzte Suche erneut. Solange sie
   * laeuft, haelt die Navigation eine wiederhergestellte Detail-Route, statt
   * sie wegen der noch fehlenden Antwort wegzuraeumen.
   *
   * Fluechtig: der Zustand gehoert zu genau diesem Nachladen.
   */
  val reloadPending: Boolean = false,
)

/**
 * Die fünf Fehlerarten des Prototyps. Die UI uebersetzt jede Art aus
 * `strings.xml`; das ViewModel traegt keinen fertigen Satz.
 */
enum class TimetableErrorKind { TIMEOUT, UNAVAILABLE, REJECTED, BAD_REQUEST, UNEXPECTED }

/**
 * Ein Fehler in der Form, die die Oberflaeche braucht: eine uebersetzbare Art
 * plus — nur wenn er wirklich taugt — der Text des Servers.
 *
 * Der Server lokalisiert seine Fehler selbst (`src/lib/http.ts`), deshalb ist
 * sein Text der bessere, wenn er den Grund kennt. Er wird aber nur
 * uebernommen, wenn er zu einem der Codes gehoert, die der Server selbst
 * formuliert, und lesbar ist. Ein lokaler Transportfehler traegt dagegen den
 * Text der Ausnahme ("Failed to connect to /10.0.2.2:443"), `efa_error`
 * reicht eine ungefilterte EFA-Meldung durch, und `bad_request` enthaelt
 * Entwicklertext ("query: String must contain …"). In allen diesen Faellen
 * bleibt [serverMessage] leer und die UI nimmt ihre eigene Uebersetzung —
 * damit steht jeder Satz genau einmal im Katalog und nicht ein drittes Mal im
 * Code.
 */
data class TimetableError(
  val kind: TimetableErrorKind,
  /** Nur ein bereits lokalisierter, lesbarer Servertext; sonst `null`. */
  val serverMessage: String? = null,
) {
  companion object {
    /** Codes, deren `message` der Server in der angefragten Sprache formuliert. */
    private val serverLocalized =
      setOf("efa_timeout", "efa_unavailable", "efa_rejected", "internal")

    /** Laenger ist keine Meldung mehr, sondern ein Rest einer Fehlerseite. */
    private const val MAX_SERVER_MESSAGE_LENGTH = 200

    fun of(error: TimetableException): TimetableError {
      val kind =
        when (error.code) {
          "efa_timeout" -> TimetableErrorKind.TIMEOUT
          "efa_unavailable", TimetableException.NETWORK -> TimetableErrorKind.UNAVAILABLE
          "efa_rejected" -> TimetableErrorKind.REJECTED
          "bad_request" -> TimetableErrorKind.BAD_REQUEST
          else -> TimetableErrorKind.UNEXPECTED
        }
      val message = error.message?.trim()
      val safe = if (error.code in serverLocalized && isReadable(message)) message else null
      return TimetableError(kind, safe)
    }

    private fun isReadable(message: String?): Boolean =
      message != null &&
        message.isNotEmpty() &&
        message.length <= MAX_SERVER_MESSAGE_LENGTH &&
        '\n' !in message &&
        '\r' !in message
  }
}
