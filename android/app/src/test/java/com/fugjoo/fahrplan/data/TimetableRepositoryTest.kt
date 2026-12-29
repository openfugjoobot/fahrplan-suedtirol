package com.fugjoo.fahrplan.data

import com.fugjoo.fahrplan.data.api.FahrplanApi
import com.fugjoo.fahrplan.data.api.dto.fahrplanJson
import com.fugjoo.fahrplan.data.repository.DefaultTimetableRepository
import com.fugjoo.fahrplan.di.NetworkModule
import com.fugjoo.fahrplan.domain.TimetableException
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop
import java.time.LocalDate
import java.time.LocalTime
import kotlinx.coroutines.runBlocking
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

/**
 * Der Netz-Client gegen MockWebServer: Query, Sprache und Fehlerform sind
 * Vertrag. Kein Test spricht mit dem echten EFA oder der Produktion — die
 * einzige Adresse ist der Mock auf 127.0.0.1.
 */
class TimetableRepositoryTest {

  private lateinit var server: MockWebServer
  private lateinit var repository: DefaultTimetableRepository

  private fun fixture(name: String): String =
    checkNotNull(javaClass.getResourceAsStream("/contracts/$name")) {
      "Vertragsdatei fehlt: $name — npm run sync:contract-fixtures"
    }.bufferedReader().use { it.readText() }

  @Before
  fun setUp() {
    server = MockWebServer()
    server.start()
    val retrofit =
      Retrofit.Builder()
        .baseUrl(server.url("/"))
        .addConverterFactory(fahrplanJson.asConverterFactory("application/json".toMediaType()))
        .build()
    repository = DefaultTimetableRepository(retrofit.create(FahrplanApi::class.java))
  }

  @After
  fun tearDown() {
    runCatching { server.shutdown() }
  }

  private fun json(body: String, code: Int = 200) =
    MockResponse().setResponseCode(code).setHeader("Content-Type", "application/json").setBody(body)

  @Test
  fun `Haltestellensuche schickt q und locale`() = runBlocking {
    server.enqueue(json(fixture("stops.ok.json")))

    val stops = repository.findStops("Bahnhof", AppLocale.ITALIAN)

    val recorded = server.takeRequest()
    assertEquals("GET", recorded.method)
    assertEquals("/api/stops", recorded.path?.substringBefore('?'))
    assertEquals("Bahnhof", recorded.requestUrl?.queryParameter("q"))
    assertEquals("it", recorded.requestUrl?.queryParameter("locale"))

    val stop: Stop = stops.single()
    assertEquals("66000468", stop.id)
    assertEquals("Bozen, Bahnhof Bozen", stop.fullName)
  }

  @Test
  fun `Verbindungssuche schickt from to date time arr und locale`() = runBlocking {
    server.enqueue(json(fixture("connections.ok.json")))

    val request =
      SearchRequest(
        from = Stop(id = "66000468", name = "Bahnhof Bozen"),
        to = Stop(id = "66000210", name = "Bahnhof Meran"),
        date = LocalDate.of(2026, 12, 29),
        time = LocalTime.of(9, 5),
      )

    val result = repository.searchConnections(request)

    val recorded = server.takeRequest()
    assertEquals("GET", recorded.method)
    assertEquals("/api/connections", recorded.path?.substringBefore('?'))
    val url = recorded.requestUrl
    assertEquals("66000468", url?.queryParameter("from"))
    assertEquals("66000210", url?.queryParameter("to"))
    assertEquals("20261229", url?.queryParameter("date"))
    assertEquals("0905", url?.queryParameter("time"))
    assertEquals("0", url?.queryParameter("arr"))
    assertEquals("en", url?.queryParameter("locale"))

    assertEquals(4, result.connections.size)
    assertEquals(Punctuality.Known(1), result.connections.first().legs.first().departure?.punctuality)
  }

  @Test
  fun `Ankunftssuche setzt arr auf 1 und Deutsch als Sprache`() = runBlocking {
    server.enqueue(json(fixture("connections.ok.json")))

    repository.searchConnections(
      SearchRequest(
        from = Stop(id = "66000468", name = "Bahnhof Bozen"),
        to = Stop(id = "66000210", name = "Bahnhof Meran"),
        date = LocalDate.of(2026, 12, 29),
        time = LocalTime.of(18, 0),
        arrival = true,
        locale = AppLocale.GERMAN,
      ),
    )

    val url = server.takeRequest().requestUrl
    assertEquals("1", url?.queryParameter("arr"))
    assertEquals("1800", url?.queryParameter("time"))
    assertEquals("de", url?.queryParameter("locale"))
  }

  @Test
  fun `Fehlerantwort wird zur Vertragsfehlermeldung`() = runBlocking {
    server.enqueue(
      json("""{"code":"efa_unavailable","message":"Fahrplan derzeit nicht erreichbar"}""", code = 502),
    )

    try {
      repository.findStops("Bahnhof", AppLocale.GERMAN)
      fail("erwartet TimetableException")
    } catch (error: TimetableException) {
      assertEquals("efa_unavailable", error.code)
      assertEquals("Fahrplan derzeit nicht erreichbar", error.message)
    }
  }

  @Test
  fun `Fehlerantwort ohne lesbaren Koerper behaelt den Statuscode`() = runBlocking {
    server.enqueue(MockResponse().setResponseCode(504).setBody("<html>gateway</html>"))

    try {
      repository.findStops("Bahnhof", AppLocale.GERMAN)
      fail("erwartet TimetableException")
    } catch (error: TimetableException) {
      assertEquals("http_504", error.code)
      assertTrue(error.message.isNullOrBlank())
    }
  }

  @Test
  fun `abgeschalteter Server wird zum Netzfehler statt zur Ausnahme`() = runBlocking {
    server.shutdown()

    try {
      repository.findStops("Bahnhof", AppLocale.GERMAN)
      fail("erwartet TimetableException")
    } catch (error: TimetableException) {
      assertEquals("network", error.code)
    }
  }

  @Test
  fun `Basisadresse bekommt den fehlenden Schraegstrich`() {
    assertEquals("https://example.test/", NetworkModule.baseUrl("https://example.test"))
    assertEquals("https://example.test/", NetworkModule.baseUrl("https://example.test/"))
  }
}
