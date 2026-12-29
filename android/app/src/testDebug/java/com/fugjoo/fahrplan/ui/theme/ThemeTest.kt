package com.fugjoo.fahrplan.ui.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Beweist, dass das native Theme aus derselben Quelle kommt wie das Web:
 * `src/styles/tokens.css`. Der Test liest die Tokens-Datei mit, damit eine
 * Markenaenderung im Web ohne neue Generierung hier auffaellt.
 *
 * Liegt in `testDebug`: `createComposeRule()` startet die Test-Activity aus
 * `ui-test-manifest`, die es nur in der Debug-Variante gibt. In `test` wuerde
 * der Test bei `testReleaseUnitTest` an einer fehlenden Activity scheitern —
 * die Theme-Pruefung ist eine Debug-Pruefung, so wie der Screenshot-Stack.
 */
@RunWith(AndroidJUnit4::class)
class ThemeTest {

  @get:Rule val composeTestRule = createComposeRule()

  private class Snapshot(
    val colors: ColorScheme,
    val semantic: FahrplanSemanticColors,
    val typography: Typography,
  )

  private fun snapshot(darkTheme: Boolean): Snapshot {
    var captured: Snapshot? = null
    composeTestRule.setContent {
      FahrplanTheme(darkTheme = darkTheme) {
        captured =
          Snapshot(
            MaterialTheme.colorScheme,
            LocalFahrplanSemanticColors.current,
            MaterialTheme.typography,
          )
      }
    }
    composeTestRule.waitForIdle()
    return checkNotNull(captured) { "FahrplanTheme hat keinen Inhalt komponiert" }
  }

  @Test
  fun lightPrimaryIsGeneratedBrand() {
    assertEquals(GeneratedColors.Brand, snapshot(darkTheme = false).colors.primary)
  }

  @Test
  fun darkPrimaryIsGeneratedBrand() {
    assertEquals(GeneratedColors.Dark.Brand, snapshot(darkTheme = true).colors.primary)
  }

  @Test
  fun lightSurfaceIsLight() {
    assertTrue(
      "helle Flaeche erwartet",
      snapshot(darkTheme = false).colors.surface.luminance() > 0.5f,
    )
  }

  @Test
  fun darkSurfaceIsDark() {
    assertTrue(
      "dunkle Flaeche erwartet",
      snapshot(darkTheme = true).colors.surface.luminance() < 0.1f,
    )
  }

  @Test
  fun lightBrandMatchesTokensCss() {
    assertEquals(token(":root", "brand"), GeneratedColors.Brand)
    assertEquals(token(":root", "surface"), GeneratedColors.Surface)
    assertEquals(token(":root", "canvas"), GeneratedColors.Canvas)
  }

  @Test
  fun darkBrandMatchesTokensCss() {
    assertEquals(token(DARK, "brand"), GeneratedColors.Dark.Brand)
    assertEquals(token(DARK, "surface"), GeneratedColors.Dark.Surface)
    assertEquals(token(DARK, "canvas"), GeneratedColors.Dark.Canvas)
  }

  @Test
  fun darkThemeIsNotTheLightTheme() {
    assertNotEquals(GeneratedColors.Brand, GeneratedColors.Dark.Brand)
    assertNotEquals(LightFahrplanColors.surface, DarkFahrplanColors.surface)
    assertNotEquals(LightFahrplanColors.onSurface, DarkFahrplanColors.onSurface)
  }

  @Test
  fun lightSemanticLineColors() {
    assertEquals(GeneratedColors.LineTrain, snapshot(darkTheme = false).semantic.lineTrain)
  }

  @Test
  fun darkSemanticLineColors() {
    assertEquals(GeneratedColors.Dark.LineTrain, snapshot(darkTheme = true).semantic.lineTrain)
  }

  @Test
  fun typographyUsesArchivoAndBricolage() {
    val typography = snapshot(darkTheme = false).typography
    assertEquals(ArchivoFamily, typography.bodyLarge.fontFamily)
    assertEquals(BricolageFamily, typography.displayLarge.fontFamily)
  }

  /** `secondary` traegt Text und darf deshalb nicht der Illustrations-Ton sein. */
  @Test
  fun secondaryIsTheReadableBrandTone() {
    assertEquals(GeneratedColors.BrandStrong, LightFahrplanColors.secondary)
    assertEquals(GeneratedColors.Dark.BrandStrong, DarkFahrplanColors.secondary)
    assertNotEquals(GeneratedColors.BrandLight, LightFahrplanColors.secondary)
    assertNotEquals(GeneratedColors.Dark.BrandLight, DarkFahrplanColors.secondary)
  }

  /** Jede Rolle mit Text darauf muss AA erreichen, in beiden Themes. */
  @Test
  fun textPairsReachAaContrast() {
    assertPairsReachAa("hell", LightFahrplanColors, textPairs(LightFahrplanColors))
    assertPairsReachAa("dunkel", DarkFahrplanColors, textPairs(DarkFahrplanColors))
  }

  /**
   * Die "Fixed"-Rollen haben Material-Baseline-Lavendel, wenn man sie nicht
   * setzt. Sie muessen aus der Marke kommen — und in beiden Themes derselbe
   * Ton sein, sonst sind sie nicht fix.
   */
  @Test
  fun fixedRolesComeFromGeneratedBrand() {
    listOf(LightFahrplanColors, DarkFahrplanColors).forEach { colors ->
      assertEquals(GeneratedColors.BrandSoft, colors.primaryFixed)
      assertEquals(GeneratedColors.BrandFaded, colors.primaryFixedDim)
      assertEquals(GeneratedColors.Ink, colors.onPrimaryFixed)
      assertEquals(GeneratedColors.BrandStrong, colors.onPrimaryFixedVariant)
      assertEquals(GeneratedColors.BrandSoft, colors.secondaryFixed)
      assertEquals(GeneratedColors.BrandFaded, colors.secondaryFixedDim)
      assertEquals(GeneratedColors.Ink, colors.onSecondaryFixed)
      assertEquals(GeneratedColors.BrandStrong, colors.onSecondaryFixedVariant)
      assertEquals(GeneratedColors.DelaySoft, colors.tertiaryFixed)
      assertEquals(GeneratedColors.DelaySoft, colors.tertiaryFixedDim)
      assertEquals(GeneratedColors.Delay, colors.onTertiaryFixed)
      assertEquals(GeneratedColors.Delay, colors.onTertiaryFixedVariant)
    }
    // Fix heisst: hell und dunkel tragen denselben Wert.
    assertEquals(LightFahrplanColors.primaryFixed, DarkFahrplanColors.primaryFixed)
    assertEquals(LightFahrplanColors.tertiaryFixed, DarkFahrplanColors.tertiaryFixed)
    // Und nicht die Baseline (M3-Lavendel #EADDFF bzw. #6750A4).
    assertNotEquals(Color(0xFFEADDFF), LightFahrplanColors.primaryFixed)
    assertNotEquals(Color(0xFF6750A4), LightFahrplanColors.primaryFixedDim)
  }

  private fun assertPairsReachAa(
    label: String,
    colors: ColorScheme,
    pairs: List<Pair<String, Pair<Color, Color>>>,
  ) {
    for ((name, pair) in pairs) {
      val (foreground, background) = pair
      val ratio = contrast(foreground, background)
      assertTrue(
        "$label: $name erreicht nur ${"%.2f".format(ratio)}:1 (AA verlangt 4,5:1)",
        ratio >= 4.5f,
      )
    }
  }

  private companion object {
    const val DARK = "[data-theme=\"dark\"]"

    /** Kontrast nach WCAG 2.2: (heller + 0,05) / (dunkler + 0,05). */
    fun contrast(foreground: Color, background: Color): Float {
      val lighter = maxOf(foreground.luminance(), background.luminance())
      val darker = minOf(foreground.luminance(), background.luminance())
      return (lighter + 0.05f) / (darker + 0.05f)
    }

    /** Text auf Flaeche — die Paare, die die UI wirklich setzt. */
    fun textPairs(c: ColorScheme): List<Pair<String, Pair<Color, Color>>> =
      listOf(
        "primary/onPrimary" to (c.primary to c.onPrimary),
        "secondary/onSecondary" to (c.secondary to c.onSecondary),
        "primaryContainer/onPrimaryContainer" to (c.primaryContainer to c.onPrimaryContainer),
        "secondaryContainer/onSecondaryContainer" to
          (c.secondaryContainer to c.onSecondaryContainer),
        "tertiary/onTertiary" to (c.tertiary to c.onTertiary),
        "tertiaryContainer/onTertiaryContainer" to (c.tertiaryContainer to c.onTertiaryContainer),
        "error/onError" to (c.error to c.onError),
        "errorContainer/onErrorContainer" to (c.errorContainer to c.onErrorContainer),
        "background/onBackground" to (c.background to c.onBackground),
        "surface/onSurface" to (c.surface to c.onSurface),
        "surfaceVariant/onSurfaceVariant" to (c.surfaceVariant to c.onSurfaceVariant),
        "inverseSurface/inverseOnSurface" to (c.inverseSurface to c.inverseOnSurface),
        "primaryFixed/onPrimaryFixed" to (c.primaryFixed to c.onPrimaryFixed),
        "primaryFixedDim/onPrimaryFixed" to (c.primaryFixedDim to c.onPrimaryFixed),
        "primaryFixed/onPrimaryFixedVariant" to (c.primaryFixed to c.onPrimaryFixedVariant),
        "secondaryFixed/onSecondaryFixed" to (c.secondaryFixed to c.onSecondaryFixed),
        "secondaryFixedDim/onSecondaryFixed" to (c.secondaryFixedDim to c.onSecondaryFixed),
        "secondaryFixed/onSecondaryFixedVariant" to
          (c.secondaryFixed to c.onSecondaryFixedVariant),
        "tertiaryFixed/onTertiaryFixed" to (c.tertiaryFixed to c.onTertiaryFixed),
        "tertiaryFixedDim/onTertiaryFixed" to (c.tertiaryFixedDim to c.onTertiaryFixed),
        "tertiaryFixed/onTertiaryFixedVariant" to
          (c.tertiaryFixed to c.onTertiaryFixedVariant),
      )

    /** Die Tokens-Datei des Web-Projekts, aus dem Modulverzeichnis `android/app`. */
    val tokensCss: String by lazy {
      val file = File("../../src/styles/tokens.css")
      assertTrue("tokens.css nicht gefunden: ${file.absolutePath}", file.isFile)
      file.readText()
    }

    fun block(selector: String): String {
      val start = tokensCss.indexOf(selector)
      assertTrue("Block $selector fehlt in tokens.css", start >= 0)
      val open = tokensCss.indexOf('{', start)
      val close = tokensCss.indexOf('}', open)
      return tokensCss.substring(open + 1, close)
    }

    fun token(selector: String, name: String): Color {
      val match = Regex("--$name\\s*:\\s*#([0-9a-fA-F]{6})").find(block(selector))
      assertTrue("Token --$name fehlt in $selector", match != null)
      val value = match!!.groupValues[1].toLong(16)
      return Color(0xFF000000L or value)
    }
  }
}
