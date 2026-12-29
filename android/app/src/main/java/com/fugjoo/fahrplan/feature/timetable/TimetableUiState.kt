package com.fugjoo.fahrplan.feature.timetable

import com.fugjoo.fahrplan.domain.TimetableException
import com.fugjoo.fahrplan.domain.model.AppLocale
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
  val errorMessage: String? = null,
)

/**
 * Der Text eines Fehlers in der Sprache der Anfrage.
 *
 * Der Server formuliert seine Fehler selbst und lokalisiert sie
 * (`src/lib/http.ts`). Dieser Text ist der beste, weil er den Grund kennt —
 * aber nur, wenn er wirklich lesbar ist. Ein lokaler Transportfehler traegt
 * dagegen den Text der Ausnahme ("Failed to connect to /10.0.2.2:443"), und
 * `efa_error` reicht eine ungefilterte EFA-Meldung durch. In beiden Faellen
 * gewinnt die Rueckfallmeldung, gespiegelt aus `src/i18n/messages`
 * (`error.timeout`, `error.unavailable`, `error.rejected`, `error.badRequest`,
 * `error.unexpected`).
 *
 * Bewusst hier und nicht in `strings.xml`: das ViewModel kennt keinen
 * `Context`, und die Meldung gehoert in den Zustand, den ein Test pruefen kann.
 */
internal object SearchErrorText {

  /** Codes, deren `message` der Server selbst lokalisiert hat. */
  private val serverCodes =
    setOf("bad_request", "efa_timeout", "efa_unavailable", "efa_rejected", "internal")

  /** Laenger ist keine Meldung mehr, sondern ein Rest einer Fehlerseite. */
  private const val MAX_SERVER_MESSAGE_LENGTH = 200

  fun of(error: TimetableException, locale: AppLocale): String {
    val message = error.message?.trim()
    if (error.code in serverCodes && isReadable(message)) return message.orEmpty()
    return fallback(error.code, locale)
  }

  fun fallback(code: String, locale: AppLocale): String =
    when (code) {
      "efa_timeout" -> text(locale, "Der Fahrplan-Server antwortet nicht.", "Il server dell'orario non risponde.", "The timetable server is not responding.")
      "efa_unavailable", TimetableException.NETWORK ->
        text(locale, "Der Fahrplan-Server ist nicht erreichbar.", "Il server dell'orario non è raggiungibile.", "The timetable server cannot be reached.")
      "efa_rejected" -> text(locale, "Der Fahrplan-Server hat die Anfrage abgelehnt.", "Il server dell'orario ha rifiutato la richiesta.", "The timetable server rejected the request.")
      "bad_request" -> text(locale, "Ungültige Anfrage", "Richiesta non valida", "Invalid request")
      else -> text(locale, "Unerwarteter Fehler.", "Errore imprevisto.", "Unexpected error.")
    }

  private fun isReadable(message: String?): Boolean =
    message != null &&
      message.isNotEmpty() &&
      message.length <= MAX_SERVER_MESSAGE_LENGTH &&
      '\n' !in message &&
      '\r' !in message

  private fun text(locale: AppLocale, german: String, italian: String, english: String): String =
    when (locale) {
      AppLocale.GERMAN -> german
      AppLocale.ITALIAN -> italian
      AppLocale.ENGLISH -> english
    }
}
