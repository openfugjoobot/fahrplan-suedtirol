package com.fugjoo.fahrplan.data.api.dto

import kotlinx.serialization.Serializable

/**
 * Wire-Form von `/api/connections`. Die Felder spiegeln
 * `contracts/openapi.yaml`; `raw` und `itdFare` fehlen bewusst, weil die API
 * sie nicht ausliefert — sie bleiben serverseitig fuer die Fahrpreisabfrage.
 */
@Serializable
data class ConnectionsResultDto(
  val origin: String? = null,
  val destination: String? = null,
  val connections: List<ConnectionDto> = emptyList(),
  val warnings: List<String> = emptyList(),
  val session: SessionDto? = null,
)

@Serializable
data class SessionDto(
  val sessionId: String? = null,
  val requestId: String? = null,
)

@Serializable
data class ConnectionDto(
  val notices: List<NoticeDto> = emptyList(),
  val depart: String? = null,
  val arrive: String? = null,
  val duration: String? = null,
  val interchange: Int? = null,
  val legs: List<LegDto> = emptyList(),
)

@Serializable
data class LegDto(
  val notices: List<NoticeDto> = emptyList(),
  val line: String? = null,
  val product: String? = null,
  val symbol: String? = null,
  val code: String? = null,
  val destination: String? = null,
  val durationMin: Int? = null,
  val departure: StopPointDto? = null,
  val arrival: StopPointDto? = null,
  val tripKey: String? = null,
  val lineStateless: String? = null,
  val intermediateStops: List<TripStopDto> = emptyList(),
  val path: String? = null,
  val mot: String? = null,
  val modeType: String? = null,
)

@Serializable
data class StopPointDto(
  val id: String? = null,
  val name: String? = null,
  val platform: String? = null,
  val planned: String? = null,
  val realtime: String? = null,
  val date: String? = null,
  val punctuality: PunctualityDto? = null,
  val coords: String? = null,
  val tariffZone: String? = null,
  val cancelled: Boolean = false,
)

@Serializable
data class TripStopDto(
  val id: String? = null,
  val name: String? = null,
  val place: String? = null,
  val time: String? = null,
  val delayMin: Int? = null,
  val skipped: Boolean = false,
  val platform: String? = null,
  val coords: String? = null,
  val tariffZone: String? = null,
)

/**
 * Eine Meldung. [url] steht im Web-Code, nicht in der OpenAPI-Datei — der
 * Client liest es trotzdem, weil die API es liefern kann.
 */
@Serializable
data class NoticeDto(
  val type: String? = null,
  val title: String? = null,
  val subtitle: String? = null,
  val html: String? = null,
  val url: String? = null,
)
