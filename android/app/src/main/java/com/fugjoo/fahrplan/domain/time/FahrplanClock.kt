package com.fugjoo.fahrplan.domain.time

import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * Die eine Uhr des nativen Clients.
 *
 * Fahrplanzeit gilt in der Zone des Fahrplans, nicht in der zufaelligen Zone des
 * Geraets: ein Testtablet in UTC und ein Telefon in Suedtirol muessen dieselbe
 * Abfahrt sehen. Deshalb gibt es genau eine Zone, [FahrplanClock.ZONE], und kein
 * `ZonedDateTime.now()` ohne sie — weder im ViewModel noch in der UI.
 *
 * Als Schnittstelle, weil Tests die Zeit festhalten muessen; die Produktion
 * nimmt [SystemFahrplanClock].
 */
interface FahrplanClock {
  fun now(): ZonedDateTime

  companion object {
    /** Fahrplanzone Suedtirol. Der einzige zulaessige Aufruf von `ZoneId.of` fuer Zeiten. */
    val ZONE: ZoneId = ZoneId.of("Europe/Rome")
  }
}

/** Die Systemuhr in der Fahrplanzone — nie in der Zone des Geraets. */
object SystemFahrplanClock : FahrplanClock {
  override fun now(): ZonedDateTime = ZonedDateTime.now(FahrplanClock.ZONE)
}
