package com.fugjoo.fahrplan.di

import com.fugjoo.fahrplan.BuildConfig
import com.fugjoo.fahrplan.data.api.FahrplanApi
import com.fugjoo.fahrplan.data.api.dto.fahrplanJson
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

/**
 * Netz und JSON fuer die Release-Variante (und jeden Test, der den echten
 * Client baut).
 *
 * Die Adresse kommt aus `BuildConfig.API_BASE_URL` — kein Hostname im Code,
 * damit Test, Vorschau und Produktion dieselbe Klasse benutzen. Es gibt keinen
 * EFA-Client: der native Client spricht ausschliesslich mit unserer API.
 */
@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {

  @Provides
  @Singleton
  fun json(): Json = fahrplanJson

  @Provides
  @Singleton
  fun okHttpClient(): OkHttpClient = OkHttpClient.Builder().build()

  @Provides
  @Singleton
  fun retrofit(client: OkHttpClient): Retrofit =
    Retrofit.Builder()
      .baseUrl(baseUrl(BuildConfig.API_BASE_URL))
      .client(client)
      .addConverterFactory(fahrplanJson.asConverterFactory("application/json".toMediaType()))
      .build()

  @Provides
  @Singleton
  fun fahrplanApi(retrofit: Retrofit): FahrplanApi = retrofit.create(FahrplanApi::class.java)

  /**
   * Retrofit verlangt eine Adresse mit abschliessendem Schraegstrich. Ein
   * fehlender Schraegstrich in einer Build-Konfiguration darf nicht erst beim
   * ersten Aufruf auffallen.
   */
  internal fun baseUrl(configured: String): String = if (configured.endsWith("/")) configured else "$configured/"
}
