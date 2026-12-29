package com.fugjoo.fahrplan.data.api

import com.fugjoo.fahrplan.data.api.dto.ConnectionsResultDto
import com.fugjoo.fahrplan.data.api.dto.StopsDto
import retrofit2.http.GET
import retrofit2.http.Query

/**
 * Die oeffentliche API der Web-App (`contracts/openapi.yaml`).
 *
 * Nur die zwei Endpunkte des vertikalen Prototyps. Datum `yyyyMMdd`, Zeit
 * `HHmm`, `arr` als "0"/"1" — Formate des Vertrags, nicht des Geraete-Locales.
 * Es gibt keine EFA-Route hier: der native Client spricht nie direkt mit EFA.
 */
interface FahrplanApi {

  /** `GET api/stops?q&locale` — Haltestellen, Adressen, Strassen, POIs. */
  @GET("api/stops")
  suspend fun findStops(
    @Query("q") query: String,
    @Query("locale") locale: String,
  ): StopsDto

  /** `GET api/connections?from&to&date&time&arr&locale` */
  @GET("api/connections")
  suspend fun findConnections(
    @Query("from") from: String,
    @Query("to") to: String,
    @Query("date") date: String,
    @Query("time") time: String,
    @Query("arr") arrival: String,
    @Query("locale") locale: String,
  ): ConnectionsResultDto
}
