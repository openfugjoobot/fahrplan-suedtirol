package com.fugjoo.fahrplan.di

import com.fugjoo.fahrplan.data.repository.DefaultTimetableRepository
import com.fugjoo.fahrplan.domain.TimetableRepository
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

/**
 * Release spricht mit der API (`BuildConfig.API_BASE_URL`). Debug bindet
 * stattdessen die gebuendelten Vertragsdateien (`src/debug`).
 */
@Module
@InstallIn(SingletonComponent::class)
abstract class NetworkRepositoryModule {

  @Binds
  @Singleton
  abstract fun bindTimetableRepository(impl: DefaultTimetableRepository): TimetableRepository
}
