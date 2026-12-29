package com.fugjoo.fahrplan.screenshot

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.feature.timetable.SheetSnap
import com.fugjoo.fahrplan.feature.timetable.TimetableError
import com.fugjoo.fahrplan.feature.timetable.TimetableErrorKind
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Die Auskunft im Bild: Ergebnisliste Peek und Full, Detail (kompakt im Blatt,
 * erweitert neben der Liste), Leer-, Lade- und Fehlerzustand.
 *
 * Die Daten sind die Fixture-Verbindungen (Bozen–Meran). Die Groessenmatrix
 * 400/610/900 × 400/500/1000 zeigt Peek, Full und Detail; die Varianten
 * ergaenzen Dunkelmodus, 1,5-fache Schrift, Italienisch/Englisch und die
 * laengsten Ortsnamen der Fixture.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TimetableScreenshotTest : ScreenshotTest() {

  // --- Ergebnisliste Peek --------------------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h400dp-xhdpi")
  fun peek400x400() {
    start()
    search()
    capture("results_peek_400x400")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun peek400x500() {
    start()
    search()
    capture("results_peek_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h1000dp-xhdpi")
  fun peek400x1000() {
    start()
    search()
    capture("results_peek_400x1000")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h400dp-xhdpi")
  fun peek610x400() {
    start()
    search()
    capture("results_peek_610x400")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h500dp-xhdpi")
  fun peek610x500() {
    start()
    search()
    capture("results_peek_610x500")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h1000dp-xhdpi")
  fun peek610x1000() {
    start()
    search()
    capture("results_peek_610x1000")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h400dp-xhdpi")
  fun peek900x400() {
    start()
    search()
    capture("results_peek_900x400")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun peek900x500() {
    start()
    search()
    capture("results_peek_900x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h1000dp-xhdpi")
  fun peek900x1000() {
    start()
    search()
    capture("results_peek_900x1000")
  }

  // --- Ergebnisliste Full --------------------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h400dp-xhdpi")
  fun full400x400() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_400x400")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun full400x500() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h1000dp-xhdpi")
  fun full400x1000() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_400x1000")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h400dp-xhdpi")
  fun full610x400() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_610x400")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h500dp-xhdpi")
  fun full610x500() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_610x500")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h1000dp-xhdpi")
  fun full610x1000() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_610x1000")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h400dp-xhdpi")
  fun full900x400() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_900x400")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun full900x500() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_900x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h1000dp-xhdpi")
  fun full900x1000() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_900x1000")
  }

  // --- Detail --------------------------------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h400dp-xhdpi")
  fun detail400x400() {
    start()
    search()
    openDetail()
    capture("detail_400x400")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun detail400x500() {
    start()
    search()
    openDetail()
    capture("detail_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h1000dp-xhdpi")
  fun detail400x1000() {
    start()
    search()
    openDetail()
    capture("detail_400x1000")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h400dp-xhdpi")
  fun detail610x400() {
    start()
    search()
    openDetail()
    capture("detail_610x400")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h500dp-xhdpi")
  fun detail610x500() {
    start()
    search()
    openDetail()
    capture("detail_610x500")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h1000dp-xhdpi")
  fun detail610x1000() {
    start()
    search()
    openDetail()
    capture("detail_610x1000")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h400dp-xhdpi")
  fun detail900x400() {
    start()
    search()
    openDetail()
    capture("detail_900x400")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun detail900x500() {
    start()
    search()
    openDetail()
    capture("detail_900x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h1000dp-xhdpi")
  fun detail900x1000() {
    start()
    search()
    openDetail()
    capture("detail_900x1000")
  }

  // --- Varianten der Liste -------------------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun peekDark() {
    start(dark = true)
    search()
    capture("results_peek_dark_400x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun peekDarkWide() {
    start(dark = true)
    search()
    capture("results_peek_dark_900x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi", fontScale = 1.5f)
  fun peekLargeFont() {
    start()
    search()
    capture("results_peek_font150_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h1000dp-xhdpi", fontScale = 1.5f)
  fun peekLargeFontTall() {
    start()
    search()
    capture("results_peek_font150_400x1000")
  }

  @Test
  @Config(qualifiers = "it-w400dp-h500dp-xhdpi")
  fun peekItalian() {
    start(locale = AppLocale.ITALIAN)
    search()
    capture("results_peek_it_400x500")
  }

  @Test
  @Config(qualifiers = "en-w400dp-h500dp-xhdpi")
  fun peekEnglish() {
    start(locale = AppLocale.ENGLISH)
    search()
    capture("results_peek_en_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun peekLongNames() {
    start()
    search(
      from = ScreenshotFixtures.longRoute.first,
      to = ScreenshotFixtures.longRoute.second,
    )
    capture("results_peek_long_names_400x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun peekLongNamesWide() {
    start()
    search(
      from = ScreenshotFixtures.longRoute.first,
      to = ScreenshotFixtures.longRoute.second,
    )
    capture("results_peek_long_names_900x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun fullDark() {
    start(dark = true)
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_dark_400x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi", fontScale = 1.5f)
  fun fullLargeFont() {
    start()
    search()
    setSnap(SheetSnap.FULL)
    capture("results_full_font150_400x500")
  }

  // --- Varianten des Details ----------------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun detailDark() {
    start(dark = true)
    search()
    openDetail()
    capture("detail_dark_400x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun detailDarkWide() {
    start(dark = true)
    search()
    openDetail()
    capture("detail_dark_900x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi", fontScale = 1.5f)
  fun detailLargeFont() {
    start()
    search()
    openDetail()
    capture("detail_font150_400x500")
  }

  @Test
  @Config(qualifiers = "it-w400dp-h500dp-xhdpi")
  fun detailItalian() {
    start(locale = AppLocale.ITALIAN)
    search()
    openDetail()
    capture("detail_it_400x500")
  }

  @Test
  @Config(qualifiers = "en-w400dp-h500dp-xhdpi")
  fun detailEnglish() {
    start(locale = AppLocale.ENGLISH)
    search()
    openDetail()
    capture("detail_en_400x500")
  }

  // --- Leer, Laden, Fehler -------------------------------------------------

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun empty400x500() {
    startTimetable(ScreenshotStates.empty)
    capture("results_empty_400x500")
  }

  @Test
  @Config(qualifiers = "de-w610dp-h500dp-xhdpi")
  fun empty610x500() {
    startTimetable(ScreenshotStates.empty)
    capture("results_empty_610x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h1000dp-xhdpi")
  fun empty900x1000() {
    startTimetable(ScreenshotStates.empty)
    capture("results_empty_900x1000")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun loading400x500() {
    startTimetable(ScreenshotStates.loading)
    capture("results_loading_400x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h500dp-xhdpi")
  fun loading900x500() {
    startTimetable(ScreenshotStates.loading)
    capture("results_loading_900x500")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun error400x500() {
    startTimetable(ScreenshotStates.error)
    capture("results_error_400x500")
  }

  @Test
  @Config(qualifiers = "de-w900dp-h1000dp-xhdpi")
  fun error900x1000() {
    startTimetable(ScreenshotStates.error)
    capture("results_error_900x1000")
  }

  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi", fontScale = 1.5f)
  fun errorLargeFont() {
    startTimetable(ScreenshotStates.error)
    capture("results_error_font150_400x500")
  }

  @Test
  @Config(qualifiers = "it-w400dp-h500dp-xhdpi")
  fun errorItalian() {
    startTimetable(
      ScreenshotStates.error.copy(error = TimetableError(TimetableErrorKind.UNAVAILABLE))
    )
    capture("results_error_it_400x500")
  }

  /**
   * Der Leerzustand auf Peek: seit der Peek-Untergrenze steht die Meldung
   * direkt unter der Ueberschrift und ist ohne Aufziehen lesbar.
   */
  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun emptyOnPeek() {
    startTimetable(ScreenshotStates.empty.copy(sheetSnap = SheetSnap.PEEK))
    capture("results_empty_peek_400x500")
  }

  /** Leerzustand im kurzen Fenster (400 dp hoch): eine Zeile Platz reicht. */
  @Test
  @Config(qualifiers = "de-w400dp-h400dp-xhdpi")
  fun emptyOnShortPeek() {
    startTimetable(ScreenshotStates.empty.copy(sheetSnap = SheetSnap.PEEK))
    capture("results_empty_peek_400x400")
  }

  /** Laden auf Peek: Spinner und Satz stehen oben im sichtbaren Streifen. */
  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun loadingOnPeek() {
    startTimetable(ScreenshotStates.loading.copy(sheetSnap = SheetSnap.PEEK))
    capture("results_loading_peek_400x500")
  }

  /** Fehler auf Peek: die Meldung ist ohne Aufziehen sichtbar. */
  @Test
  @Config(qualifiers = "de-w400dp-h500dp-xhdpi")
  fun errorOnPeek() {
    startTimetable(ScreenshotStates.error.copy(sheetSnap = SheetSnap.PEEK))
    capture("results_error_peek_400x500")
  }
}
