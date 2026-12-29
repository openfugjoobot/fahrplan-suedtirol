package com.fugjoo.fahrplan.data

import androidx.test.core.app.ApplicationProvider
import com.fugjoo.fahrplan.data.repository.FixtureTimetableRepository
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop
import java.time.LocalDate
import java.time.LocalTime
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * Die Debug-Variante liest die gebuendelten Vertragsdateien aus `res/raw`. Der
 * Test beweist genau das, was `scripts/sync-contract-fixtures.mjs` herstellt:
 * die Ressourcennamen (`connections_ok`, `stops_ok`) passen und der Inhalt ist
 * die Vertragsdatei.
 *
 * Liegt in `testDebug`, weil die Klasse selbst nur in der Debug-Variante
 * existiert — `testReleaseUnitTest` wuerde sonst nicht kompilieren.
 */
@RunWith(RobolectricTestRunner::class)
class FixtureTimetableRepositoryTest {

  private val repository =
    FixtureTimetableRepository(ApplicationProvider.getApplicationContext())

  private val request =
    SearchRequest(
      from = Stop(id = "66000468", name = "Bahnhof Bozen"),
      to = Stop(id = "66000210", name = "Bahnhof Meran"),
      date = LocalDate.of(2026, 12, 29),
      time = LocalTime.of(9, 5),
      locale = AppLocale.GERMAN,
    )

  @Test
  fun `Verbindungen kommen aus der gebuendelten Vertragsdatei`() = runBlocking {
    val result = repository.searchConnections(request)

    assertEquals(4, result.connections.size)
    assertEquals("Bozen, Bahnhof Bozen", result.origin)
    assertEquals(Punctuality.Known(0), result.connections.first().legs.first().arrival?.punctuality)
  }

  @Test
  fun `Haltestellensuche findet den gebuendelten Treffer`() = runBlocking {
    val stops = repository.findStops("bahnhof", AppLocale.ITALIAN)

    assertEquals(1, stops.size)
    assertEquals("66000468", stops.single().id)
    assertEquals("Bozen, Bahnhof Bozen", stops.single().fullName)
  }

  @Test
  fun `zu kurze Anfrage liefert nichts`() = runBlocking {
    assertTrue(repository.findStops("ba", AppLocale.GERMAN).isEmpty())
  }

  @Test
  fun `unbekannter Suchtext liefert nichts statt Fantasiedaten`() = runBlocking {
    assertTrue(repository.findStops("Mondbasis", AppLocale.GERMAN).isEmpty())
  }
}
