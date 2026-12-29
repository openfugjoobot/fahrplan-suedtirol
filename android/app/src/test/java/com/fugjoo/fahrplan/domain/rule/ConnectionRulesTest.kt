package com.fugjoo.fahrplan.domain.rule

import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Punctuality
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Die Fachregeln der Verbindungsliste.
 *
 * Zwei Regeln tragen die Ehrlichkeit des Prototyps: ein Fussweg ist kein
 * Umstieg, und „puenktlich“ darf nur aus einer gemessenen Prognose folgen.
 * Beides steht hier ohne UI, damit die Regel an einer Stelle geprueft wird und
 * nicht in der Zeile noch einmal.
 *
 * Die Zeitfaelle decken die beiden Grenzen ab, an denen Anzeigen sonst
 * kippen: eine zu fruehe Fahrt (negativer Delta) und eine Fahrt ueber
 * Mitternacht. Die Zeiten bleiben dabei genau die von EFA; gerechnet wird
 * nichts nach — die Union traegt den Delta.
 */
class ConnectionRulesTest {

  // --- Umstiege -------------------------------------------------------------

  @Test
  fun walkToBusIsDirect() {
    val legs = listOf(walk("99"), ride("5", "3"))

    assertEquals(0, countInterchanges(legs))
    assertFalse(isRideLeg(legs[0]))
    assertTrue(isRideLeg(legs[1]))
  }

  @Test
  fun busWalkTrainIsOneInterchange() {
    // Bus -> Fussweg -> Bahn: der Weg dazwischen ist kein Umstieg, der
    // Wechsel Bus/Bahn schon.
    val legs = listOf(ride("5", "3"), walk("100"), ride("6", "6"))

    assertEquals(1, countInterchanges(legs))
  }

  @Test
  fun threeRidesCountTwoInterchanges() {
    val legs = listOf(ride("5", "3"), ride("6", "3"), walk("99"), ride("1", "2"))

    assertEquals(2, countInterchanges(legs))
  }

  @Test
  fun walkOnlyConnectionHasNoInterchange() {
    assertEquals(0, countInterchanges(listOf(walk("99"))))
  }

  @Test
  fun emptyLegListHasNoInterchange() {
    assertEquals(0, countInterchanges(emptyList()))
  }

  // --- Puenktlichkeit -------------------------------------------------------

  @Test
  fun unknownRealtimeNeverSaysPunctual() {
    // EFA schickt ohne Prognose oft dieselbe Zeit als Echtzeit. Sie bleibt
    // Unknown und darf deshalb keinen Hinweis tragen.
    val display = timeDisplay(planned = "19:20", realtime = "19:20", punctuality = Punctuality.Unknown)

    assertEquals("19:20", display.main)
    assertEquals(TimeHint.NONE, display.hint)
    assertNull(display.planned)
  }

  @Test
  fun unknownRealtimeStaysSilentEvenWhenTheClocksDiffer() {
    val display = timeDisplay(planned = "19:20", realtime = "19:27", punctuality = Punctuality.Unknown)

    assertEquals(TimeHint.NONE, display.hint)
    assertNull(display.planned)
  }

  @Test
  fun knownZeroIsPunctual() {
    val display = timeDisplay(planned = "19:20", realtime = "19:20", punctuality = Punctuality.Known(0))

    assertEquals(TimeHint.PUNCTUAL, display.hint)
    assertEquals(0, display.delayMin)
    assertNull(display.planned)
  }

  @Test
  fun knownDelayShowsRealtimeAndPlannedTime() {
    val display = timeDisplay(planned = "19:20", realtime = "19:27", punctuality = Punctuality.Known(7))

    assertEquals("19:27", display.main)
    assertEquals("19:20", display.planned)
    assertEquals(TimeHint.DELAY, display.hint)
    assertEquals(7, display.delayMin)
  }

  @Test
  fun negativeDeltaStaysNegative() {
    // Zu frueh ist eine Abweichung, kein „puenktlich“.
    val display = timeDisplay(planned = "19:20", realtime = "19:17", punctuality = Punctuality.Known(-3))

    assertEquals("19:17", display.main)
    assertEquals("19:20", display.planned)
    assertEquals(TimeHint.DELAY, display.hint)
    assertEquals(-3, display.delayMin)
  }

  @Test
  fun midnightDeltaKeepsTheClockTimesOfEfa() {
    // Abfahrt 23:58, tatsaechlich 00:03: Die Anzeige nimmt beide Zeiten, wie
    // EFA sie liefert, und traegt den Delta aus der Union.
    val display = timeDisplay(planned = "23:58", realtime = "00:03", punctuality = Punctuality.Known(5))

    assertEquals("00:03", display.main)
    assertEquals("23:58", display.planned)
    assertEquals(TimeHint.DELAY, display.hint)
    assertEquals(5, display.delayMin)
  }

  @Test
  fun knownDeltaWithoutRealtimeFallsBackToThePlannedTime() {
    val display = timeDisplay(planned = "19:20", realtime = null, punctuality = Punctuality.Known(4))

    assertEquals("19:20", display.main)
    // Planzeit und Hauptzeit waeren derselbe Text — dann nur der Delta.
    assertNull(display.planned)
    assertEquals(TimeHint.DELAY, display.hint)
    assertEquals(4, display.delayMin)
  }

  @Test
  fun missingTimesShowAPlaceholder() {
    val display = timeDisplay(planned = null, realtime = null, punctuality = Punctuality.Unknown)

    assertEquals("–", display.main)
    assertEquals(TimeHint.NONE, display.hint)
  }

  // --- Fixtures -------------------------------------------------------------

  private fun ride(line: String, modeType: String) =
    Leg(line = line, product = "Regionalbus", destination = "Meran", durationMin = 20, modeType = modeType)

  private fun walk(modeType: String) =
    Leg(line = "", product = "Fussweg", destination = "Meran", durationMin = 4, modeType = modeType)
}
