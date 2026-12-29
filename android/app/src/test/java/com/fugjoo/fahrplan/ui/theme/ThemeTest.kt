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

  private companion object {
    const val DARK = "[data-theme=\"dark\"]"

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
