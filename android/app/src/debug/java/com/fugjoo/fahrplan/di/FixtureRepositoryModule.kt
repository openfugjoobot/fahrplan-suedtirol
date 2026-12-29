package com.fugjoo.fahrplan.di

import com.fugjoo.fahrplan.data.repository.FixtureTimetableRepository
import com.fugjoo.fahrplan.domain.TimetableRepository
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

/**
 * Debug bindet die gebuendelten Vertragsdateien. Release hat die Gegenprobe in
 * `src/release` — beide Varianten binden genau eine Umsetzung, deshalb gibt es
 * hier keine Verzweigung zur Laufzeit.
 */
@Module
@InstallIn(SingletonComponent::class)
abstract class FixtureRepositoryModule {

  @Binds
  @Singleton
  abstract fun bindTimetableRepository(impl: FixtureTimetableRepository): TimetableRepository
}
