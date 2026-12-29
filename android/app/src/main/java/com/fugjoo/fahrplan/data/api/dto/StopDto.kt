package com.fugjoo.fahrplan.data.api.dto

import kotlinx.serialization.Serializable

/**
 * Wire-Form von `/api/stops`. Die Antwort ist ein Objekt, keine nackte Liste —
 * `{ "stops": [...] }` (siehe `src/app/api/stops/route.ts`).
 */
@Serializable
data class StopsDto(
  val stops: List<StopDto> = emptyList(),
)

/**
 * Ein Treffer der Haltestellensuche. Alle Felder sind optional, weil der
 * Vertrag nur `id` und `name` verlangt; die Mapper setzen Vorgaben, statt bei
 * einem fehlenden Feld zu scheitern.
 */
@Serializable
data class StopDto(
  val id: String? = null,
  val name: String? = null,
  val fullName: String? = null,
  val place: String? = null,
  val coords: String? = null,
  /** EFA-MOT-Liste, z. B. "0,5,6". */
  val modes: String? = null,
  /** `stop`, `address`, `street`, `poi` oder `location`. */
  val kind: String? = null,
  /** EFA-Qualitaet; hoeher ist besser. */
  val quality: Double? = null,
)
