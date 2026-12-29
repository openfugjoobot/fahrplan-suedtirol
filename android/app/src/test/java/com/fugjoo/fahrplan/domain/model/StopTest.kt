package com.fugjoo.fahrplan.domain.model

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Der Anzeigename eines Treffers. Die Regel ist klein, aber sie entscheidet,
 * welcher Name in der UI und im Vorlesetext steht: immer der vollstaendige,
 * damit vier Busbahnhoefe unterscheidbar bleiben.
 */
class StopTest {

  @Test
  fun fullNameWinsOverTheShortName() {
    val stop = Stop(id = "1", name = "Busbahnhof", fullName = "Bozen, Busbahnhof")

    assertEquals("Bozen, Busbahnhof", stop.displayName)
  }

  @Test
  fun missingOrBlankFullNameFallsBackToTheName() {
    assertEquals("Meran, Therme", Stop(id = "1", name = "Meran, Therme").displayName)
    assertEquals(
      "Meran, Therme",
      Stop(id = "1", name = "Meran, Therme", fullName = "   ").displayName,
    )
  }
}
