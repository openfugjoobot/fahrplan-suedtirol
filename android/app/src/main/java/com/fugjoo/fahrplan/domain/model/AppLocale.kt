package com.fugjoo.fahrplan.domain.model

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
