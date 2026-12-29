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
 *
 * Die Sprache ist bewusst ein Provider und kein fester Wert: `current()` liest
 * die Geraetesprache **bei jedem Aufruf**. Nur so traegt die naechste Anfrage
 * nach einem Sprachwechsel die neue Sprache, ohne dass das ViewModel neu
 * entsteht.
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
    assertEquals(AppLocale.GERMAN, AppModule.appLocaleProvider().current())

    Locale.setDefault(Locale.forLanguageTag("it"))
    assertEquals(AppLocale.ITALIAN, AppModule.appLocaleProvider().current())
  }

  @Test
  fun theSameProviderReadsTheLanguageAgainForTheNextRequest() {
    val provider = AppModule.appLocaleProvider()

    Locale.setDefault(Locale.forLanguageTag("de"))
    assertEquals(AppLocale.GERMAN, provider.current())

    Locale.setDefault(Locale.forLanguageTag("it"))
    assertEquals(AppLocale.ITALIAN, provider.current())

    Locale.setDefault(Locale.forLanguageTag("en-GB"))
    assertEquals(AppLocale.ENGLISH, provider.current())
  }

  @Test
  fun unknownLanguagesFallBackToEnglish() {
    Locale.setDefault(Locale.forLanguageTag("fr-FR"))

    assertEquals(AppLocale.ENGLISH, AppModule.appLocaleProvider().current())
  }
}
