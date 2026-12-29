package com.fugjoo.fahrplan.di

import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.time.FahrplanClock
import com.fugjoo.fahrplan.domain.time.SystemFahrplanClock
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import java.util.Locale

/**
 * Die zwei Bindungen, die [com.fugjoo.fahrplan.feature.timetable.TimetableViewModel]
 * zusaetzlich zum Repository braucht: die Fahrplanuhr und die Sprache.
 *
 * Die Uhr ist bewusst die Systemuhr in `Europe/Rome`; Tests bauen das ViewModel
 * weiter direkt mit einer festen Uhr, statt den Graphen zu starten.
 *
 * Die Sprache kommt aus dem Geraet und faellt wie im Web auf Englisch zurueck.
 * Sie wird ohne `@Singleton` gelesen: ein Sprachwechsel erzeugt die Activity
 * neu, und die naechste Anfrage soll die neue Sprache tragen. Ein bereits
 * laufendes ViewModel behaelt seine Sprache — fuer den Prototyp genuegt das,
 * weil es keinen Sprachwechsel in der App selbst gibt.
 */
@Module
@InstallIn(SingletonComponent::class)
object AppModule {

  @Provides fun fahrplanClock(): FahrplanClock = SystemFahrplanClock

  @Provides
  fun appLocale(): AppLocale = AppLocale.fromTag(Locale.getDefault().toLanguageTag())
}
