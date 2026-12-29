package com.fugjoo.fahrplan.domain

import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop

/**
 * Der Zugang zu den Fahrplandaten — die einzige Schnittstelle, die die UI
 * kennt. Zwei Umsetzungen: das Netz (`DefaultTimetableRepository`, Release und
 * Test) und die gebuendelten Vertragsdateien (`FixtureTimetableRepository`,
 * Debug). Beide liefern Domain-Typen, nie DTOs.
 */
interface TimetableRepository {
  /**
   * Vorschlaege fuer Start und Ziel.
   *
   * Bei zu kurzen Anfragen verhalten sich die beiden Umsetzungen bewusst
   * unterschiedlich — diese Schnittstelle verspricht dort keine Gleichheit:
   *
   * - Netz (`DefaultTimetableRepository`): `/api/stops` beantwortet weniger als
   *   drei getrimmte Zeichen mit HTTP 400 `bad_request`
   *   (`src/app/api/stops/route.ts`). Der Client macht daraus eine
   *   [TimetableException] mit `code == "bad_request"`; einen leeren Treffer
   *   gibt es auf diesem Weg nicht.
   * - Debug-Fixture (`FixtureTimetableRepository`): liefert ohne Netz und ohne
   *   Fehler eine leere Liste, damit die Demo-Suche nicht in einen Fehlerdialog
   *   laeuft.
   *
   * Die UI haelt die Untergrenze deshalb selbst ein, bevor sie fragt. Die
   * Fehleruebersetzung prueft `TimetableRepositoryTest` an einem Fehlerkoerper,
   * die leere Liste der Fixture `FixtureTimetableRepositoryTest`.
   */
  suspend fun findStops(query: String, locale: AppLocale): List<Stop>

  /** Verbindungen zu einer Anfrage. Leer ist ein gueltiges Ergebnis. */
  suspend fun searchConnections(request: SearchRequest): ConnectionsResult
}

/**
 * Fehler einer Fahrplan-Anfrage in der Form, die die UI braucht.
 *
 * [code] ist der Code der API (`bad_request`, `efa_timeout`, `efa_unavailable`,
 * `efa_rejected`, `internal`) oder ein lokaler Fall: `network`, wenn das Geraet
 * nicht durchkommt, `invalid_response`, wenn die Antwort nicht zum Vertrag
 * passt, `http_<status>`, wenn der Server einen Fehler ohne lesbaren Koerper
 * schickt. [message] ist der Text des Servers in der angefragten Sprache und
 * darf fehlen — dann formuliert die UI ihren eigenen.
 */
class TimetableException(val code: String, override val message: String? = null) : Exception(message) {
  companion object {
    const val NETWORK = "network"
    const val INVALID_RESPONSE = "invalid_response"
  }
}
