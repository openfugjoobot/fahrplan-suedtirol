package com.fugjoo.fahrplan.domain.model

import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter

/**
 * Eine Suchanfrage: Start, Ziel, Zeitpunkt und Richtung.
 *
 * Datum und Zeit sind zonenlos (`LocalDate`/`LocalTime`) — die Fahrplanzeit
 * gilt in Europe/Rome, egal in welcher Zone das Geraet steht. Die Formatierung
 * passiert erst hier beim Aufbau der Anfrage, damit kein `ZonedDateTime` und
 * keine Geraetezone in den Query gelangt.
 */
data class SearchRequest(
  val from: Stop,
  val to: Stop,
  val date: LocalDate,
  val time: LocalTime,
  /** `true` = Ankunft bis, `false` = Abfahrt ab. */
  val arrival: Boolean = false,
  /**
   * Sprache der Anfrage. Der Endpunkt verlangt `locale`; der Weg dorthin ist
   * diese Anfrage, deshalb reist die Sprache mit. Vorgabe ist Englisch wie
   * `DEFAULT_LOCALE` im Web.
   */
  val locale: AppLocale = AppLocale.DEFAULT,
) {
  /** EFA-Format `yyyyMMdd`, unabhaengig von der Geraetezone. */
  val dateParam: String get() = date.format(DateTimeFormatter.BASIC_ISO_DATE)

  /** EFA-Format `HHmm`; `09:05` wird `0905`. */
  val timeParam: String
    get() = "${time.hour.toString().padStart(2, '0')}${time.minute.toString().padStart(2, '0')}"

  /** `1` = Ankunft bis, `0` = Abfahrt ab — der Vertrag kennt nur diese zwei Werte. */
  val arrivalParam: String get() = if (arrival) "1" else "0"
}
