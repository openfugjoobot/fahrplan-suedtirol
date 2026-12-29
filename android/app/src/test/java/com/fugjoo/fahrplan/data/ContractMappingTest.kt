package com.fugjoo.fahrplan.data

import com.fugjoo.fahrplan.data.api.dto.ConnectionsResultDto
import com.fugjoo.fahrplan.data.api.dto.PunctualityDto
import com.fugjoo.fahrplan.data.api.dto.StopsDto
import com.fugjoo.fahrplan.data.api.dto.fahrplanJson
import com.fugjoo.fahrplan.data.api.dto.toDomain
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.StopKind
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Prueft den Mapper gegen die Vertragsdateien, die `contracts/fixtures/`
 * festhaelt (Web erzeugt sie, `scripts/sync-contract-fixtures.mjs` kopiert sie
 * hierher). Der Test liest die unveraenderte Datei — eine Vertragsaenderung im
 * Web faellt damit sofort auf, statt erst auf dem Geraet.
 *
 * Kein Netz, kein Mock: nur JSON rein, Domain raus.
 */
class ContractMappingTest {

  private fun fixture(name: String): String =
    checkNotNull(javaClass.getResourceAsStream("/contracts/$name")) {
      "Vertragsdatei fehlt: $name — npm run sync:contract-fixtures"
    }.bufferedReader().use { it.readText() }

  private fun connections() =
    fahrplanJson.decodeFromString<ConnectionsResultDto>(fixture("connections.ok.json")).toDomain()

  private fun stops() =
    fahrplanJson.decodeFromString<StopsDto>(fixture("stops.ok.json")).toDomain()

  @Test
  fun `Verbindungen behalten Herkunft Ziel Anzahl und Sitzung`() {
    val result = connections()

    assertEquals("Bozen, Bahnhof Bozen", result.origin)
    assertEquals("Meran, Bahnhof Meran", result.destination)
    assertEquals(4, result.connections.size)
    assertEquals(emptyList<String>(), result.warnings)
    assertEquals("EFA0138462687", result.session?.sessionId)
    assertEquals("1", result.session?.requestId)
  }

  @Test
  fun `Etappen und Zwischenhalte werden vollstaendig gemappt`() {
    val connection = connections().connections.first()

    assertEquals("11:36", connection.depart)
    assertEquals("12:15", connection.arrive)
    assertEquals("00:39", connection.duration)
    assertEquals(0, connection.interchange)
    assertEquals(1, connection.legs.size)

    val leg = connection.legs.first()
    assertEquals("16135", leg.line)
    assertEquals("Regionalzug", leg.product)
    assertEquals("REG", leg.symbol)
    assertEquals("Meran", leg.destination)
    assertEquals(39, leg.durationMin)
    assertEquals("5", leg.tripKey)
    assertEquals("6", leg.modeType)
    assertEquals(9, leg.intermediateStops.size)

    val departure = requireNotNull(leg.departure) { "Abfahrtshalt fehlt" }
    assertEquals("66000468", departure.id)
    assertEquals("Bozen, Bahnhof Bozen", departure.name)
    assertEquals("1A", departure.platform)
    assertEquals("11:35", departure.planned)
    assertEquals("11:36", departure.realtime)
    assertEquals("2026-10-18", departure.date)
    assertEquals("apb:4001", departure.tariffZone)
    assertEquals(false, departure.cancelled)

    val middle = leg.intermediateStops.first()
    assertEquals("Bozen, Bahnhof Bozen Süd - Messe", middle.name)
    assertEquals(0, middle.delayMin)
    assertEquals("11:40", middle.time)
  }

  @Test
  fun `Puengtlich null bleibt von unbekannt unterscheidbar`() {
    val leg = connections().connections.first().legs.first()

    // Der Unterschied, den die Union erzwingt: 0 ist eine Aussage, Unknown nicht.
    assertEquals(Punctuality.Known(0), leg.arrival?.punctuality)
    assertEquals(Punctuality.Known(1), leg.departure?.punctuality)
    assertNotEquals(Punctuality.Unknown, leg.arrival?.punctuality)
  }

  @Test
  fun `known ohne Zahl und unknown ohne Zahl werden nie puenktlich`() {
    assertEquals(Punctuality.Known(0), PunctualityDto(kind = "known", delayMin = 0).toDomain())
    assertEquals(Punctuality.Known(-2), PunctualityDto(kind = "known", delayMin = -2).toDomain())
    assertEquals(Punctuality.Unknown, PunctualityDto(kind = "known", delayMin = null).toDomain())
    assertEquals(Punctuality.Unknown, PunctualityDto(kind = "unknown", delayMin = 0).toDomain())
    assertEquals(Punctuality.Unknown, PunctualityDto(kind = null, delayMin = 3).toDomain())
    assertEquals(Punctuality.Unknown, (null as PunctualityDto?).toDomain())

    // Aus JSON: `delayMin` fehlt, obwohl `known` dasteht.
    val ohneZahl = fahrplanJson.decodeFromString<PunctualityDto>("""{"kind":"known"}""").toDomain()
    assertEquals(Punctuality.Unknown, ohneZahl)
  }

  @Test
  fun `Haltestellen behalten kind fullName und quality`() {
    val stops = stops()

    assertEquals(1, stops.size)
    val stop = stops.single()
    assertEquals("66000468", stop.id)
    assertEquals("Bahnhof Bozen", stop.name)
    assertEquals("Bozen, Bahnhof Bozen", stop.fullName)
    assertEquals("Bozen", stop.place)
    assertEquals("11.358386,46.496637", stop.coords)
    assertEquals("0,5,6,7,17", stop.modes)
    assertEquals(StopKind.STOP, stop.kind)
    assertEquals(1000.0, stop.quality ?: 0.0, 0.0)
  }

  @Test
  fun `unbekannte Felder werden ignoriert`() {
    // Dieselbe Datei, zwei Felder mehr — auf oberster Ebene und im Treffer.
    val root = fahrplanJson.parseToJsonElement(fixture("stops.ok.json")).jsonObject
    val stopsArray = root["stops"] as JsonArray
    val patchedStop = JsonObject(stopsArray.first().jsonObject + ("anotherField" to JsonPrimitive(42)))
    val patched =
      JsonObject(
        root +
          ("brandNewField" to JsonPrimitive("egal")) +
          ("stops" to JsonArray(listOf(patchedStop) + stopsArray.drop(1))),
      )

    val stops = fahrplanJson.decodeFromString<StopsDto>(patched.toString()).toDomain()
    assertEquals("66000468", stops.single().id)
    assertTrue(stops.single().name.isNotBlank())
    assertEquals(StopKind.STOP, stops.single().kind)
  }

  @Test
  fun `Sprachwerte der API sind genau de it en`() {
    assertEquals(listOf("de", "it", "en"), AppLocale.entries.map { it.apiValue })
    assertEquals(AppLocale.ENGLISH, AppLocale.DEFAULT)
    assertEquals(AppLocale.GERMAN, AppLocale.fromTag("de-AT"))
    assertEquals(AppLocale.ITALIAN, AppLocale.fromTag("it"))
    assertEquals(AppLocale.ENGLISH, AppLocale.fromTag("fr"))
    assertEquals(AppLocale.ENGLISH, AppLocale.fromTag(null))
  }
}
