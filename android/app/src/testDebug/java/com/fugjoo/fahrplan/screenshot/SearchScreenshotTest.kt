package com.fugjoo.fahrplan.screenshot

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.fugjoo.fahrplan.domain.model.AppLocale
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Die Suche im Bild: Kaltstart, Vorschlaege, Laden, Fehler — in der Matrix aus
 * Breite, Hoehe, Theme, Schriftgroesse und Sprache.
 *
 * Die Bilder pruefen Darstellung (Umbruch, Kuerzung, Abstaende), nicht
 * Verhalten. Fokus, Debounce und Abbruch bleiben Sache der Behavior-Tests.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SearchScreenshotTest : ScreenshotTest() {

  // --- Kaltstart: die Suche liegt oben -------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h400dp-xhdpi")
  fun coldStart400x400() {
    start()
    capture("search_cold_400x400")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun coldStart400x500() {
    start()
    capture("search_cold_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h1000dp-xhdpi")
  fun coldStart400x1000() {
    start()
    capture("search_cold_400x1000")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h400dp-xhdpi")
  fun coldStart610x400() {
    start()
    capture("search_cold_610x400")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h500dp-xhdpi")
  fun coldStart610x500() {
    start()
    capture("search_cold_610x500")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h1000dp-xhdpi")
  fun coldStart610x1000() {
    start()
    capture("search_cold_610x1000")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h400dp-xhdpi")
  fun coldStart900x400() {
    start()
    capture("search_cold_900x400")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun coldStart900x500() {
    start()
    capture("search_cold_900x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h1000dp-xhdpi")
  fun coldStart900x1000() {
    start()
    capture("search_cold_900x1000")
  }

  // --- Vorschlaege ---------------------------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun suggestions400x500() {
    start()
    suggest()
    capture("search_suggestions_400x500")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h500dp-xhdpi")
  fun suggestions610x500() {
    start()
    suggest()
    capture("search_suggestions_610x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun suggestions900x500() {
    start()
    suggest()
    capture("search_suggestions_900x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h1000dp-xhdpi")
  fun suggestions400x1000() {
    start()
    suggest()
    capture("search_suggestions_400x1000")
  }

  // --- Varianten -----------------------------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun coldStartDark() {
    start(dark = true)
    capture("search_cold_dark_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi", fontScale = 1.5f)
  fun coldStartLargeFont() {
    start()
    capture("search_cold_font150_400x500")
  }

  @Test
  @Config(qualifiers = "it-w400dp-h500dp-xhdpi")
  fun coldStartItalian() {
    start(locale = AppLocale.ITALIAN)
    capture("search_cold_it_400x500")
  }

  @Test
  @Config(qualifiers = "en-w400dp-h500dp-xhdpi")
  fun coldStartEnglish() {
    start(locale = AppLocale.ENGLISH)
    capture("search_cold_en_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun suggestionsDark() {
    start(dark = true)
    suggest()
    capture("search_suggestions_dark_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi", fontScale = 1.5f)
  fun suggestionsLargeFont() {
    start()
    suggest()
    capture("search_suggestions_font150_400x500")
  }

  @Test
  @Config(qualifiers = "it-w400dp-h500dp-xhdpi")
  fun suggestionsItalian() {
    start(locale = AppLocale.ITALIAN)
    suggest()
    capture("search_suggestions_it_400x500")
  }

  // --- Laden und Fehler der Suche -----------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun searchLoading() {
    startSearch(ScreenshotStates.searchLoading)
    capture("search_loading_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun searchError() {
    startSearch(ScreenshotStates.searchError)
    capture("search_error_400x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun searchErrorWide() {
    startSearch(ScreenshotStates.searchError)
    capture("search_error_900x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi", fontScale = 1.5f)
  fun searchErrorLargeFont() {
    startSearch(ScreenshotStates.searchError)
    capture("search_error_font150_400x500")
  }
}
