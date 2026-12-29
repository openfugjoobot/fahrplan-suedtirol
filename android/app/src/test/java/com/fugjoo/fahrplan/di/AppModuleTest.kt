package com.fugjoo.fahrplan.di

import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.time.SystemFahrplanClock
import java.util.Locale
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

/**
 * Die zwei Bindungen, die das ViewModel aus Hilt bekommt. Der Test ruft die
 * Provider direkt: damit ist die Ableitung der Sprache pruefbar, ohne einen
 * Hilt-Graphen zu starten.
 */
class AppModuleTest {

  private val original: Locale = Locale.getDefault()

  @After
  fun restoreDefaultLocale() {
    Locale.setDefault(original)
  }

  @Test
  fun theClockIsTheSystemClockOfTheTimetableZone() {
    assertSame(SystemFahrplanClock, AppModule.fahrplanClock())
  }

  @Test
  fun theLocaleFollowsTheSystemLanguage() {
    Locale.setDefault(Locale.forLanguageTag("de-AT"))
    assertEquals(AppLocale.GERMAN, AppModule.appLocale())

    Locale.setDefault(Locale.forLanguageTag("it"))
    assertEquals(AppLocale.ITALIAN, AppModule.appLocale())
  }

  @Test
  fun unknownLanguagesFallBackToEnglish() {
    Locale.setDefault(Locale.forLanguageTag("fr-FR"))

    assertEquals(AppLocale.ENGLISH, AppModule.appLocale())
  }
}
