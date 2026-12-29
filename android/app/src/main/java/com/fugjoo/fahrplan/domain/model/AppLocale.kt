package com.fugjoo.fahrplan.domain.model

import java.util.Locale

/**
 * Sprache einer Anfrage an die eigene API.
 *
 * Der Vertrag kennt genau drei Werte (`contracts/openapi.yaml`, Parameter
 * `Locale`). EFA selbst hat nur Deutsch und Italienisch; Englisch bekommt
 * deshalb deutsche Ortsnamen (siehe `efaLanguage` im Web). Was nicht `de` oder
 * `it` ist, faellt auf Englisch zurueck wie `DEFAULT_LOCALE` im Web.
 */
enum class AppLocale(val apiValue: String) {
  GERMAN("de"),
  ITALIAN("it"),
  ENGLISH("en"),
  ;

  companion object {
    /** Ohne erkannte Sprache: Englisch, wie im Web. */
    val DEFAULT: AppLocale = ENGLISH

    /**
     * Sprache aus einem BCP-47-Tag ("de-AT", "it", "en-GB"). Das Regionsteil
     * faellt weg; alles Unbekannte wird Englisch.
     */
    fun fromTag(tag: String?): AppLocale {
      val language = tag?.trim()?.lowercase()?.substringBefore('-')?.substringBefore('_').orEmpty()
      return entries.firstOrNull { it.apiValue == language } ?: DEFAULT
    }
  }
}

/**
 * Die Sprache **zum Zeitpunkt der Anfrage**, nicht zum Zeitpunkt des
 * ViewModel-Baus.
 *
 * Ein Sprachwechsel erzeugt die Activity neu, aber ein laufendes ViewModel
 * (etwa waehrend einer Suche) darf seine Sprache nicht einfrieren. Deshalb
 * liest der Provider bei jeder Anfrage neu; die Produktion nimmt
 * [SystemAppLocaleProvider], Tests einen festen Wert.
 */
fun interface AppLocaleProvider {
  fun current(): AppLocale
}

/** Die Geraetesprache, bei jedem Aufruf frisch gelesen. */
object SystemAppLocaleProvider : AppLocaleProvider {
  override fun current(): AppLocale = AppLocale.fromTag(Locale.getDefault().toLanguageTag())
}
