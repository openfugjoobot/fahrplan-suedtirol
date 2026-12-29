package com.fugjoo.fahrplan.feature.results

import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsConfiguration
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertContentDescriptionEquals
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeLeft
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Notice
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.StopPoint
import com.fugjoo.fahrplan.ui.components.LineBadge
import com.fugjoo.fahrplan.ui.components.LineKind
import com.fugjoo.fahrplan.ui.components.PunctualityLabel
import com.fugjoo.fahrplan.ui.components.lineKind
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * Verhalten einer Verbindungszeile.
 *
 * Robolectric statt Geraet: der Test braucht echte Ressourcen (drei Sprachen,
 * Markenschrift, Theme) und keine Pixel. Die Datei liegt deshalb in
 * `testDebug`, weil `createComposeRule()` die Activity aus
 * `ui-test-manifest` startet, die es nur in der Debug-Variante gibt.
 *
 * Sichtbarkeit und Vorlesen sind getrennt: die sichtbaren Texte stehen im
 * unmerged tree (reine Darstellung), der Zeilenknoten traegt genau einen Satz.
 * Deshalb fragen die Sichtbarkeitstests mit `useUnmergedTree = true`.
 *
 * Kein Test spricht mit dem Netz; jede Zeile wird aus Fixtures gebaut.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-420dpi")
class ConnectionRowTest {

  @get:Rule val rule = createComposeRule()

  private val requestedDate = LocalDate.of(2026, 12, 29)

  // --- Sichtbare Zeile ------------------------------------------------------

  @Test
  fun rowShowsTimesDurationAndLine() {
    setRow(connection())

    rule.onNodeWithText("11:36", useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithText("12:15", useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithText("39 min", substring = true, useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithText("direct", substring = true, useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithText("R 16135", useUnmergedTree = true).assertIsDisplayed()
  }

  @Test
  fun unknownRealtimeNeverClaimsPunctuality() {
    // Ohne Prognose steht unter der Zeit nichts: kein „on time“, kein „+N“.
    setRow(
      connection(
        departure = stop(planned = "11:35", realtime = "11:35"),
        arrival = stop(planned = "12:15", realtime = "12:15"),
      )
    )

    rule.onAllNodesWithText("on time", useUnmergedTree = true).assertCountEquals(0)
    rule.onAllNodesWithText("+1", useUnmergedTree = true).assertCountEquals(0)
    // Die Planzeit steht trotzdem gross da.
    rule.onNodeWithText("11:35", useUnmergedTree = true).assertIsDisplayed()
  }

  @Test
  fun knownZeroSaysPunctualOnlyOnce() {
    // Abfahrt und Ankunft puenktlich: das Wort steht genau einmal, sonst
    // wiederholt sich jede Zeile der Liste.
    setRow(
      connection(
        departure = stop(planned = "11:36", realtime = "11:36", punctuality = Punctuality.Known(0)),
        arrival = stop(planned = "12:15", realtime = "12:15", punctuality = Punctuality.Known(0)),
      )
    )

    rule.onAllNodesWithText("on time", useUnmergedTree = true).assertCountEquals(1)
  }

  @Test
  fun delayShowsRealtimeAndPlannedTimeWithDelta() {
    setRow(
      connection(
        departure = stop(planned = "11:35", realtime = "11:36", punctuality = Punctuality.Known(1)),
        arrival = stop(planned = "12:15", realtime = "12:15", punctuality = Punctuality.Known(0)),
      )
    )

    rule.onNodeWithText("11:36", useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithText("11:35", useUnmergedTree = true).assertIsDisplayed()
    rule.onAllNodesWithText("+1", useUnmergedTree = true).assertCountEquals(1)
    rule.onNodeWithText("+1", useUnmergedTree = true).assertIsDisplayed()
    // Die Ankunft wiederholt das „on time“ der Abfahrt nicht.
    rule.onAllNodesWithText("on time", useUnmergedTree = true).assertCountEquals(1)
  }

  @Test
  fun arrivalDelayStaysVisibleWhenTheDepartureIsOnTime() {
    setRow(
      connection(
        departure = stop(planned = "11:36", realtime = "11:36", punctuality = Punctuality.Known(0)),
        arrival = stop(planned = "12:15", realtime = "12:22", punctuality = Punctuality.Known(7)),
      )
    )

    rule.onAllNodesWithText("on time", useUnmergedTree = true).assertCountEquals(1)
    rule.onAllNodesWithText("+7", useUnmergedTree = true).assertCountEquals(1)
    rule.onNodeWithText("+7", useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithText("12:15", useUnmergedTree = true).assertIsDisplayed()
  }

  @Test
  fun otherDateIsNamedUnderTheDeparture() {
    setRow(
      connection(departure = stop(planned = "11:35", realtime = null, date = "2026-12-30")),
      requestedDate = requestedDate,
    )

    rule.onNodeWithText("On 30.12", useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithTag("connection_row").assert(hasContentDescription("On 30.12", substring = true))
  }

  @Test
  fun longLineChainStaysHorizontallyReachable() {
    // Genug Etappen, dass die Kette breiter ist als die Zeile — auch mit den
    // schmalen Schriftbreiten von Robolectric.
    setRow(connection(legs = (1..14).map { bus("Bus $it") }))

    val chain = rule.onNodeWithTag("leg_chain", useUnmergedTree = true)
    chain.assert(hasScrollAction())
    // Der Anfang ist nicht abgeschnitten: das erste Badge steht im Bild.
    rule.onNodeWithText("Bus 1", useUnmergedTree = true).assertIsDisplayed()

    // Und das Ende ist durch Wischen erreichbar, nicht nur vorhanden.
    repeat(3) {
      chain.performTouchInput { swipeLeft() }
      rule.waitForIdle()
    }
    rule.onAllNodesWithTag("leg_badge", useUnmergedTree = true).onLast().assertIsDisplayed()
    rule.onNodeWithText("Bus 14", useUnmergedTree = true).assertIsDisplayed()
  }

  @Test
  fun walkLegShowsMinutesAndIsAnnouncedAsWalk() {
    setRow(connection(legs = listOf(bus("Bus 5"), walk(durationMin = 9), train("16135"))))

    rule.onNodeWithText("9′", useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithTag("connection_row").assert(hasContentDescription("Walk 9 minutes", substring = true))
  }

  // --- Die eine Vorlesezeile ------------------------------------------------

  @Test
  fun rowSpeaksOneCompleteSentence() {
    setRow(describedConnection())

    // Ein Satz mit Abfahrt, Hinweis, Kette, Dauer, Umstieg, Ankunft, Meldung.
    rule
      .onNodeWithTag("connection_row")
      .assertContentDescriptionEquals(
        "Departure 11:36, planned 11:35, Delay 1 minute, Bus 150, Walk 9 minutes, " +
          "R 16135, 39 minutes, 1 change, Arrival 12:15, on time, Alerts for this connection"
      )
  }

  @Test
  @Config(qualifiers = "de")
  fun rowSentenceFollowsTheCatalog() {
    // Derselbe Satz aus den deutschen Ressourcen: nichts ist im Code getextet.
    setRow(describedConnection())

    rule
      .onNodeWithTag("connection_row")
      .assertContentDescriptionEquals(
        "Abfahrt 11:36, planmäßig 11:35, 1 Minute Verspätung, Bus 150, Fußweg 9 Minuten, " +
          "R 16135, 39 Minuten, 1× umsteigen, Ankunft 12:15, pünktlich, Meldungen zur Verbindung"
      )
  }

  @Test
  fun rowKeepsVisibleTextOutOfTheAccessibleNode() {
    // Der zusammengefasste Knoten darf NEBEN der Beschreibung keinen
    // Textinhalt tragen: sonst liest TalkBack beides oder nur die Fragmente.
    setRow(describedConnection())

    val config = rule.onNodeWithTag("connection_row").fetchSemanticsNode().config
    assertFalse("Zeile darf keinen Textknoten-Inhalt tragen", config.contains(SemanticsProperties.Text))
    val descriptions = config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()
    assertEquals("Genau eine Beschreibung", 1, descriptions.size)
    // Und die sichtbaren Texte stehen weiterhin im Baum, nur nicht fuer TalkBack.
    rule.onNodeWithText("11:36", useUnmergedTree = true).assertIsDisplayed()
    rule.onNodeWithText("39 min", substring = true, useUnmergedTree = true).assertIsDisplayed()
    // Im Baum der Hilfsmittel steht kein sichtbarer Text mehr, nur der Satz.
    rule.onAllNodesWithText("39 min", substring = true).assertCountEquals(0)
    rule.onAllNodesWithText("11:36").assertCountEquals(0)
  }

  @Test
  fun noticesAreSpokenAsAlert() {
    val leg =
      train("16135").copy(notices = listOf(Notice(type = "tripInfo", title = "Sperre", html = "<p>Sperre</p>")))
    setRow(connection(legs = listOf(leg)))

    rule
      .onNodeWithTag("connection_row")
      .assert(hasContentDescription("Alerts for this connection", substring = true))
    // Das Zeichen selbst ist Darstellung, keine zweite Ansage.
    rule.onNodeWithText("!", useUnmergedTree = true).assertIsDisplayed()
  }

  @Test
  fun cancelledDepartureIsSpokenAsCancelled() {
    setRow(
      connection(
        departure = stop(planned = "11:36", realtime = "11:36", punctuality = Punctuality.Known(0), cancelled = true)
      )
    )

    rule.onNodeWithTag("connection_row").assert(hasContentDescription("Departure 11:36, cancelled", substring = true))
    assertFalse(
      "Ein Ausfall ist kein „on time“",
      rule.onNodeWithTag("connection_row").spokenSentence().contains("on time"),
    )
  }

  // --- Klickziel und Auswahl ------------------------------------------------

  @Test
  fun wholeRowIsOneClickTarget() {
    var clicks = 0
    setRow(connection(), onClick = { clicks += 1 })

    // Ein Tipp mitten in der Zeile (auf die grosse Zeit) waehlt sie aus …
    rule.onNodeWithText("11:36", useUnmergedTree = true).performClick()
    // … die Zeile selbst bleibt das eine Klickziel …
    rule.onNodeWithTag("connection_row").assert(hasClickAction())
    // … und es gibt kein zweites Klickziel in der Zeile.
    rule.onAllNodes(hasClickAction()).assertCountEquals(1)

    assertEquals(1, clicks)
  }

  @Test
  fun selectedRowKeepsNativeSelectedState() {
    setRow(connection(), selected = true)

    rule.onNodeWithTag("connection_row").assertIsSelected()
    // Die Auswahl bleibt Semantik, nicht ein zweiter Satz im Vorlesetext.
    assertFalse(
      "Auswahl gehoert nicht in den Vorlesetext",
      rule.onNodeWithTag("connection_row").spokenSentence().contains("selected"),
    )
  }

  @Test
  fun unselectedRowIsNotSelected() {
    setRow(connection(), selected = false)

    rule.onNodeWithTag("connection_row").assertIsNotSelected()
  }

  // --- PunctualityLabel als eigene Komponente --------------------------------

  @Test
  fun unknownPunctualityIsNamedAsMissingRealtime() {
    setLabel(Punctuality.Unknown)

    rule.onNodeWithTag("punctuality_label").assertContentDescriptionEquals("no real-time data")
    rule.onNodeWithText("no real-time data", useUnmergedTree = true).assertIsDisplayed()
    // Nicht zusaetzlich als eigener Text fuer TalkBack.
    rule.onAllNodesWithText("no real-time data").assertCountEquals(0)
    assertNoVisibleTextDouble(rule.onNodeWithTag("punctuality_label").fetchSemanticsNode().config)
  }

  @Test
  fun knownZeroIsNamedPunctual() {
    setLabel(Punctuality.Known(0))

    rule.onNodeWithTag("punctuality_label").assertContentDescriptionEquals("on time")
    rule.onNodeWithText("on time", useUnmergedTree = true).assertIsDisplayed()
    rule.onAllNodesWithText("on time").assertCountEquals(0)
    assertNoVisibleTextDouble(rule.onNodeWithTag("punctuality_label").fetchSemanticsNode().config)
  }

  @Test
  fun delayLabelIsOneSentenceWithPlannedTime() {
    setLabel(Punctuality.Known(1), planned = "11:35")

    rule.onNodeWithTag("punctuality_label").assertContentDescriptionEquals("11:35, Delay 1 minute")
    rule.onNodeWithText("+1", useUnmergedTree = true).assertIsDisplayed()
    // Weder Vorzeichen noch Planzeit stehen zusaetzlich im Baum der Hilfsmittel.
    rule.onAllNodesWithText("+1").assertCountEquals(0)
    rule.onAllNodesWithText("11:35").assertCountEquals(0)
    assertNoVisibleTextDouble(rule.onNodeWithTag("punctuality_label").fetchSemanticsNode().config)
  }

  @Test
  fun earlyArrivalIsAnnouncedAsSuch() {
    setLabel(Punctuality.Known(-1))

    rule.onNodeWithTag("punctuality_label").assertContentDescriptionEquals("1 minute early")
    rule.onNodeWithText("-1", useUnmergedTree = true).assertIsDisplayed()
  }

  @Test
  fun cancelledTripShowsNoPunctualityAtAll() {
    setLabel(Punctuality.Known(0), cancelled = true)

    rule.onAllNodesWithText("on time", useUnmergedTree = true).assertCountEquals(0)
    rule.onAllNodesWithTag("punctuality_label").assertCountEquals(0)
  }

  // --- LineBadge als eigene Komponente --------------------------------------

  @Test
  fun lineKindComesFromTheEfaCodes() {
    // mode.type 6 ist ein Zug, motType 6 bei der STA ein Regionalbus.
    assertEquals(LineKind.TRAIN, lineKind(code = null, modeType = "6", mot = null))
    assertEquals(LineKind.BUS, lineKind(code = null, modeType = null, mot = "6"))
    assertEquals(LineKind.BUS, lineKind(code = null, modeType = null, mot = "5,6,7"))
    // 17 ist der Ersatzbus, auch wenn mode.type einen normalen Bus nennt.
    assertEquals(LineKind.REPLACEMENT, lineKind(code = "17", modeType = "3", mot = null))
    assertEquals(LineKind.WALK, lineKind(code = null, modeType = "90", mot = null))
    assertEquals(LineKind.WALK, lineKind(code = null, modeType = "98", mot = null))
    assertEquals(LineKind.WALK, lineKind(code = null, modeType = "99", mot = null))
    assertEquals(LineKind.WALK, lineKind(code = null, modeType = "100", mot = null))
    assertEquals(LineKind.CABLEWAY, lineKind(code = null, modeType = "12", mot = null))
  }

  @Test
  fun lineBadgeKeepsSublines() {
    setBadge(bus("135.1"))

    rule.onNodeWithText("135.1").assertIsDisplayed()
  }

  @Test
  fun numericSymbolIsNotUsedAsTrainPrefix() {
    // Vinschgaubahn: `symbol` traegt dort die Liniennummer 250, nicht die
    // Gattung. Das Badge zeigt "R 7038".
    setBadge(train(line = "7038", symbol = "250", product = "Regionalzug"))

    rule.onNodeWithText("R 7038").assertIsDisplayed()
    rule.onAllNodesWithText("250").assertCountEquals(0)
  }

  @Test
  fun emptyLineIsAnnouncedAsUnknownLine() {
    setBadge(bus(""))

    rule.onNodeWithTag("leg_badge").assertContentDescriptionEquals("Unknown line")
    rule.onNodeWithText("–", useUnmergedTree = true).assertIsDisplayed()
    rule.onAllNodesWithText("–").assertCountEquals(0)
    assertNoVisibleTextDouble(rule.onNodeWithTag("leg_badge").fetchSemanticsNode().config)
  }

  @Test
  fun walkBadgeSpeaksItsDurationOnce() {
    setBadge(walk(durationMin = 9))

    rule.onNodeWithTag("leg_badge").assertContentDescriptionEquals("Walk 9 minutes")
    // Der sichtbare Wert „9′“ ist Darstellung, keine zweite Ansage.
    rule.onNodeWithText("9′", useUnmergedTree = true).assertIsDisplayed()
    rule.onAllNodesWithText("9′").assertCountEquals(0)
    assertNoVisibleTextDouble(rule.onNodeWithTag("leg_badge").fetchSemanticsNode().config)
  }

  @Test
  fun badgeIsNotWiderThanTheRowNeeds() {
    setBadge(bus("150"))

    val bounds = rule.onNodeWithTag("leg_badge").getUnclippedBoundsInRoot()
    // 34 dp Mindestbreite; die Messung rundet auf ganze Pixel.
    assertTrue("Badge muss mindestens 34 dp breit sein", bounds.right - bounds.left >= 33.dp)
  }

  // --- Helfer ---------------------------------------------------------------

  /** Der eine Satz, den der Zeilenknoten traegt. */
  private fun androidx.compose.ui.test.SemanticsNodeInteraction.spokenSentence(): String =
    fetchSemanticsNode().config.getOrNull(SemanticsProperties.ContentDescription).orEmpty().single()

  /** Ein Knoten mit Beschreibung darf keinen sichtbaren Text daneben tragen. */
  private fun assertNoVisibleTextDouble(config: SemanticsConfiguration) {
    assertFalse(
      "Beschreibung und sichtbarer Text am selben Knoten werden doppelt vorgelesen",
      config.contains(SemanticsProperties.Text),
    )
  }

  private fun setRow(
    connection: Connection,
    selected: Boolean = false,
    onClick: () -> Unit = {},
    requestedDate: LocalDate? = null,
  ) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        ConnectionRow(
          connection = connection,
          selected = selected,
          onClick = onClick,
          requestedDate = requestedDate,
        )
      }
    }
  }

  private fun setLabel(punctuality: Punctuality, planned: String? = null, cancelled: Boolean = false) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        PunctualityLabel(
          punctuality = punctuality,
          planned = planned,
          cancelled = cancelled,
          modifier = Modifier.testTag("punctuality_label"),
        )
      }
    }
  }

  private fun setBadge(leg: Leg) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        LineBadge(leg = leg, modifier = Modifier.padding(8.dp))
      }
    }
  }

  private fun describedConnection(): Connection {
    val first =
      bus("Bus 150", durationMin = 12)
        .copy(
          departure = stop(planned = "11:35", realtime = "11:36", punctuality = Punctuality.Known(1)),
          notices = listOf(Notice(type = "tripInfo", title = "Sperre", html = "<p>Sperre</p>")),
        )
    val last =
      train("16135", durationMin = 27)
        .copy(arrival = stop(planned = "12:15", realtime = "12:15", punctuality = Punctuality.Known(0)))

    return Connection(
      depart = "11:36",
      arrive = "12:15",
      duration = "00:39",
      interchange = 1,
      legs = listOf(first, walk(durationMin = 9), last),
    )
  }

  private fun connection(
    departure: StopPoint = stop(planned = "11:36", realtime = "11:36", punctuality = Punctuality.Known(0)),
    arrival: StopPoint = stop(planned = "12:15", realtime = "12:15", punctuality = Punctuality.Known(0)),
    legs: List<Leg> = listOf(train("16135", departure = departure, arrival = arrival)),
    interchange: Int = 0,
  ) =
    Connection(
      depart = departure.planned,
      arrive = arrival.planned,
      duration = "00:39",
      interchange = interchange,
      legs = legs,
    )

  private fun stop(
    name: String = "Bozen, Bahnhof Bozen",
    planned: String?,
    realtime: String?,
    punctuality: Punctuality = Punctuality.Unknown,
    date: String? = "2026-12-29",
    cancelled: Boolean = false,
  ) =
    StopPoint(
      name = name,
      planned = planned,
      realtime = realtime,
      date = date,
      punctuality = punctuality,
      cancelled = cancelled,
    )

  private fun train(
    line: String,
    symbol: String? = "REG",
    product: String = "Regionalzug",
    durationMin: Int = 39,
    departure: StopPoint? = stop(planned = "11:36", realtime = "11:36", punctuality = Punctuality.Known(0)),
    arrival: StopPoint? = stop(planned = "12:15", realtime = "12:15", punctuality = Punctuality.Known(0)),
  ) =
    Leg(
      line = line,
      product = product,
      symbol = symbol,
      code = "0",
      destination = "Meran",
      durationMin = durationMin,
      departure = departure,
      arrival = arrival,
      modeType = "6",
    )

  private fun bus(line: String, durationMin: Int = 12) =
    Leg(
      line = line,
      product = "Regionalbus",
      code = "5",
      destination = "Meran",
      durationMin = durationMin,
      modeType = "3",
    )

  private fun walk(durationMin: Int) =
    Leg(
      line = "",
      product = "Fussweg",
      destination = "Meran",
      durationMin = durationMin,
      modeType = "99",
    )
}
