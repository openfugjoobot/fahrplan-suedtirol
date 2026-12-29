package com.fugjoo.fahrplan.domain.model

import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime
import java.util.TimeZone
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

/**
 * Das Wire-Format der Anfrage ist Vertrag (`contracts/openapi.yaml`): EFA
 * erwartet `yyyyMMdd` und `HHmm`. Datum und Zeit sind zonenlos; die
 * Geraetezone darf hier nichts verschieben — weder in UTC noch weit oestlich
 * von Rom.
 */
class SearchRequestTest {

  private lateinit var originalZone: TimeZone

  private val from = Stop(id = "start-id", name = "Bozen, Busbahnhof")
  private val to = Stop(id = "dest-id", name = "Meran, Therme")

  @Before
  fun setUp() {
    originalZone = TimeZone.getDefault()
  }

  @After
  fun tearDown() {
    TimeZone.setDefault(originalZone)
  }

  private fun request(
    date: LocalDate = LocalDate.of(2026, 12, 29),
    time: LocalTime = LocalTime.of(9, 5),
    arrival: Boolean = false,
  ) = SearchRequest(from = from, to = to, date = date, time = time, arrival = arrival)

  @Test
  fun requestFormatsDateAndTimeForTheApi() {
    val request = request()

    assertEquals("20261229", request.dateParam)
    assertEquals("0905", request.timeParam)
  }

  @Test
  fun dateAndTimeIgnoreADeviceZoneInUtc() {
    TimeZone.setDefault(TimeZone.getTimeZone("UTC"))

    val request = request()

    assertEquals("20261229", request.dateParam)
    assertEquals("0905", request.timeParam)
  }

  @Test
  fun dateAndTimeIgnoreADeviceZoneEastOfRome() {
    // UTC+14: der Geraetetag ist dem Fahrplan einen Tag voraus.
    TimeZone.setDefault(TimeZone.getTimeZone("Pacific/Kiritimati"))

    val request = request()

    assertEquals("20261229", request.dateParam)
    assertEquals("0905", request.timeParam)
  }

  @Test
  fun midnightRolloverKeepsTheRequestedDay() {
    TimeZone.setDefault(TimeZone.getTimeZone("UTC"))

    assertEquals("20261229", request(time = LocalTime.of(0, 5)).dateParam)
    assertEquals("0005", request(time = LocalTime.of(0, 5)).timeParam)
    assertEquals("20261229", request(time = LocalTime.of(23, 59)).dateParam)
    assertEquals("2359", request(time = LocalTime.of(23, 59)).timeParam)
  }

  @Test
  fun requestBuiltFromTheRomeClockKeepsTheRomeDayAtMidnight() {
    // 00:05 in Rom ist in UTC noch der Vortag — die Anfrage darf nicht rutschen.
    TimeZone.setDefault(TimeZone.getTimeZone("UTC"))
    val now = ZonedDateTime.parse("2026-12-30T00:05:00+01:00[Europe/Rome]")

    val request = SearchRequest(from = from, to = to, date = now.toLocalDate(), time = now.toLocalTime())

    assertEquals("20261230", request.dateParam)
    assertEquals("0005", request.timeParam)
  }

  @Test
  fun arrivalAndDepartureAreEncodedAsOneAndZero() {
    assertEquals("0", request(arrival = false).arrivalParam)
    assertEquals("1", request(arrival = true).arrivalParam)
  }

  @Test
  fun localeDefaultsToEnglish() {
    assertEquals(AppLocale.ENGLISH, request().locale)
  }

  @Test
  fun stopIdsAreTheOnlyIdentifiersOfTheRequest() {
    val request = request()

    assertEquals("start-id", request.from.id)
    assertEquals("dest-id", request.to.id)
  }
}
