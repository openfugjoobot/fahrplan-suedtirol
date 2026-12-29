package com.fugjoo.fahrplan.data.repository

import com.fugjoo.fahrplan.data.api.FahrplanApi
import com.fugjoo.fahrplan.data.api.dto.ApiErrorDto
import com.fugjoo.fahrplan.data.api.dto.fahrplanJson
import com.fugjoo.fahrplan.data.api.dto.toDomain
import com.fugjoo.fahrplan.domain.TimetableException
import com.fugjoo.fahrplan.domain.TimetableRepository
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop
import java.io.IOException
import javax.inject.Inject
import kotlinx.serialization.SerializationException
import retrofit2.HttpException

/**
 * Das Netz-Repository: die API der Web-App ueber Retrofit.
 *
 * Es kennt nur die oeffentliche API. Ein Fehler wird hier einmal in
 * [TimetableException] uebersetzt, damit weder ViewModel noch UI Retrofit-,
 * OkHttp- oder Serialization-Typen sehen.
 */
class DefaultTimetableRepository
@Inject
constructor(
  private val api: FahrplanApi,
) : TimetableRepository {

  override suspend fun findStops(query: String, locale: AppLocale): List<Stop> =
    guarded { api.findStops(query = query, locale = locale.apiValue).toDomain() }

  override suspend fun searchConnections(request: SearchRequest): ConnectionsResult =
    guarded {
      api
        .findConnections(
          from = request.from.id,
          to = request.to.id,
          date = request.dateParam,
          time = request.timeParam,
          arrival = request.arrivalParam,
          locale = request.locale.apiValue,
        )
        .toDomain()
    }

  /**
   * Ein Fehlerpfad fuer beide Endpunkte. `HttpException` traegt den Koerper mit dem
   * Text des Servers; fehlt er (Proxy, HTML), bleibt der Statuscode.
   */
  private suspend fun <T> guarded(block: suspend () -> T): T =
    try {
      block()
    } catch (error: HttpException) {
      throw error.toTimetableException()
    } catch (error: IOException) {
      throw TimetableException(TimetableException.NETWORK, error.message)
    } catch (error: SerializationException) {
      throw TimetableException(TimetableException.INVALID_RESPONSE, error.message)
    }

  private fun HttpException.toTimetableException(): TimetableException {
    val body = runCatching { response()?.errorBody()?.string() }.getOrNull()
    val parsed =
      body
        ?.takeIf { it.isNotBlank() }
        ?.let { runCatching { fahrplanJson.decodeFromString<ApiErrorDto>(it) }.getOrNull() }
    val code = parsed?.code?.takeIf { it.isNotBlank() } ?: "http_${code()}"
    return TimetableException(code, parsed?.message?.takeIf { it.isNotBlank() })
  }
}
