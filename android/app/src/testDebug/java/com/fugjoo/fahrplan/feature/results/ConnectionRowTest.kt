package com.fugjoo.fahrplan.feature.results

import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assert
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
import androidx.compose.ui.test.onNodeWithContentDescription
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
import com.fugjoo.fahrplan.ui.components.lineKind
import com.fugjoo.fahrplan.ui.components.PunctualityLabel
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import java.time.LocalDate
import org.junit.Assert.assertEquals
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
 * Kein Test spricht mit dem Netz; jede Zeile wird aus Fixtures gebaut.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-420dpi")
class ConnectionRowTest {

  @get:Rule val rule = createComposeRule()

  private val requestedDate = LocalDate.of(2026, 12, 29)

  @Test
  fun rowShowsTimesDurationAndLine() {
    setRow(connection())

    rule.onNodeWithText("11:36").assertIsDisplayed()
    rule.onNodeWithText("12:15").assertIsDisplayed()
    rule.onNodeWithText("39 min", substring = true).assertIsDisplayed()
    rule.onNodeWithText("direct", substring = true).assertIsDisplayed()
    rule.onNodeWithText("R 16135").assertIsDisplayed()
  }

  @Test
  fun unknownRealtimeNeverClaimsPunctuality() {
    // Ohne Prognose steht unter der Zeit nichts: kein „on time“, kein „+N“.
    setRow(connection(departure = stop(planned = "11:35", realtime = "11:35"), arrival = stop(planned = "12:15", realtime = "12:15")))

    rule.onAllNodesWithText("on time", useUnmergedTree = true).assertCountEquals(0)
    rule.onAllNodesWithText("+1", useUnmergedTree = true).assertCountEquals(0)
    // Die Planzeit steht trotzdem gross da.
    rule.onNodeWithText("11:35").assertIsDisplayed()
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

    // Gezaehlt wird der sichtbare Text, nicht der zusammengefasste Zeilenknoten.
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

    rule.onNodeWithText("11:36").assertIsDisplayed()
    rule.onNodeWithText("11:35").assertIsDisplayed()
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
    rule.onNodeWithText("12:15").assertIsDisplayed()
  }

  @Test
  fun wholeRowIsOneClickTarget() {
    var clicks = 0
    setRow(connection(), onClick = { clicks += 1 })

    // Ein Tipp mitten in der Zeile (auf die grosse Zeit) waehlt sie aus …
    rule.onNodeWithText("11:36", useUnmergedTree = true).performClick()
    // … und es gibt kein zweites Klickziel in der Zeile.
    rule.onAllNodes(hasClickAction()).assertCountEquals(1)

    assertEquals(1, clicks)
  }

  @Test
  fun selectedRowIsMarkedForScreenReaders() {
    setRow(connection(), selected = true)

    rule.onNodeWithTag("connection_row").assertIsSelected()
  }

  @Test
  fun unselectedRowIsNotSelected() {
    setRow(connection(), selected = false)

    rule.onNodeWithTag("connection_row").assertIsNotSelected()
  }

  @Test
  fun talkBackHearsDepartureAndArrivalInsteadOfBareNumbers() {
    setRow(connection())

    rule.onNodeWithTag("connection_row").assert(hasContentDescription("Departure 11:36", substring = true))
    rule.onNodeWithTag("connection_row").assert(hasContentDescription("Arrival 12:15", substring = true))
    rule.onNodeWithTag("connection_row").assert(hasContentDescription("39 minutes", substring = true))
  }

  @Test
  fun interchangeComesFromTheWalkAwareRuleNotFromTheWire() {
    // Bus -> Fussweg -> Bahn ist EIN Umstieg; der Wire-Wert 2 darf ihn nicht
    // ueberschreiben.
    setRow(connection(legs = listOf(bus("150"), walk(durationMin = 3), train("16135")), interchange = 2))

    rule.onNodeWithText("1 change", substring = true).assertIsDisplayed()
    rule.onAllNodesWithText("2 changes", useUnmergedTree = true).assertCountEquals(0)
  }

  @Test
  fun otherDateIsNamedUnderTheDeparture() {
    setRow(
      connection(departure = stop(planned = "11:35", realtime = null, date = "2026-12-30")),
      requestedDate = requestedDate,
    )

    rule.onNodeWithText("On 30.12").assertIsDisplayed()
  }

  @Test
  fun noticesAreAnnounced() {
    val leg = train("16135").copy(notices = listOf(Notice(type = "tripInfo", title = "Sperre", html = "<p>Sperre</p>")))
    setRow(connection(legs = listOf(leg)))

    rule.onNodeWithContentDescription("Alerts for this connection").assertIsDisplayed()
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
    setRow(connection(legs = listOf(bus("Bus 5"), walk(durationMin = 9), train("R 16135"))))

    rule.onNodeWithText("9′").assertIsDisplayed()
    rule.onNodeWithContentDescription("Walk 9 minutes").assertIsDisplayed()
  }

  // --- PunctualityLabel als eigene Komponente --------------------------------

  @Test
  fun unknownPunctualityIsNamedAsMissingRealtime() {
    setLabel(Punctuality.Unknown)

    rule.onNodeWithText("no real-time data").assertIsDisplayed()
    rule.onAllNodesWithText("on time", useUnmergedTree = true).assertCountEquals(0)
  }

  @Test
  fun knownZeroIsNamedPunctual() {
    setLabel(Punctuality.Known(0))

    rule.onNodeWithText("on time").assertIsDisplayed()
  }

  @Test
  fun earlyArrivalIsAnnouncedAsSuch() {
    setLabel(Punctuality.Known(-1))

    rule.onNodeWithText("-1").assertIsDisplayed()
    rule.onNodeWithContentDescription("1 minute early").assertIsDisplayed()
  }

  @Test
  fun cancelledTripShowsNoPunctualityAtAll() {
    setLabel(Punctuality.Known(0), cancelled = true)

    rule.onAllNodesWithText("on time", useUnmergedTree = true).assertCountEquals(0)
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
    assertEquals(LineKind.WALK, lineKind(code = null, modeType = "99", mot = null))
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

    rule.onNodeWithContentDescription("Unknown line").assertIsDisplayed()
  }

  @Test
  fun badgeIsNotWiderThanTheRowNeeds() {
    setBadge(bus("150"))

    val bounds = rule.onNodeWithTag("leg_badge").getUnclippedBoundsInRoot()
    // 34 dp Mindestbreite; die Messung rundet auf ganze Pixel.
    assertTrue("Badge muss mindestens 34 dp breit sein", bounds.right - bounds.left >= 33.dp)
  }

  // --- Helfer ---------------------------------------------------------------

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

  private fun setLabel(punctuality: Punctuality, cancelled: Boolean = false) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        PunctualityLabel(punctuality = punctuality, cancelled = cancelled)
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
  ) =
    StopPoint(
      name = name,
      planned = planned,
      realtime = realtime,
      date = date,
      punctuality = punctuality,
    )

  private fun train(
    line: String,
    symbol: String? = "REG",
    product: String = "Regionalzug",
    departure: StopPoint? = stop(planned = "11:36", realtime = "11:36", punctuality = Punctuality.Known(0)),
    arrival: StopPoint? = stop(planned = "12:15", realtime = "12:15", punctuality = Punctuality.Known(0)),
  ) =
    Leg(
      line = line,
      product = product,
      symbol = symbol,
      code = "0",
      destination = "Meran",
      durationMin = 39,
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
