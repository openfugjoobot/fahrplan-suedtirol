package com.fugjoo.fahrplan.di

import com.fugjoo.fahrplan.domain.model.AppLocaleProvider
import com.fugjoo.fahrplan.domain.model.SystemAppLocaleProvider
import com.fugjoo.fahrplan.domain.time.FahrplanClock
import com.fugjoo.fahrplan.domain.time.SystemFahrplanClock
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent

/**
 * Die zwei Bindungen, die [com.fugjoo.fahrplan.feature.timetable.TimetableViewModel]
 * zusaetzlich zum Repository braucht: die Fahrplanuhr und die Sprache.
 *
 * Die Uhr ist bewusst die Systemuhr in `Europe/Rome`; Tests bauen das ViewModel
 * weiter direkt mit einer festen Uhr, statt den Graphen zu starten.
 *
 * Die Sprache ist ein [AppLocaleProvider], kein fester Wert: `current()` liest
 * die Geraetesprache bei **jeder** Anfrage. Ein Sprachwechsel erzeugt zwar die
 * Activity neu, aber ein ViewModel kann eine laufende Suche ueberleben — die
 * naechste Anfrage traegt trotzdem die neue Sprache. Der Provider ist
 * zustandslos und braucht deshalb kein `@Singleton`.
 */
@Module
@InstallIn(SingletonComponent::class)
object AppModule {

  @Provides fun fahrplanClock(): FahrplanClock = SystemFahrplanClock

  @Provides fun appLocaleProvider(): AppLocaleProvider = SystemAppLocaleProvider
}
