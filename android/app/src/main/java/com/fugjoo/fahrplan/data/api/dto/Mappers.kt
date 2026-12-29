package com.fugjoo.fahrplan.data.api.dto

import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Notice
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.Session
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.domain.model.StopKind
import com.fugjoo.fahrplan.domain.model.StopPoint
import com.fugjoo.fahrplan.domain.model.TripStop
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * Die eine JSON-Konfiguration des Clients.
 *
 * `ignoreUnknownKeys`: eine neue Serverversion darf ein Feld ergaenzen, ohne den
 * Client zu brechen. `explicitNulls = false` schreibt keine `null`-Felder,
 * falls mal etwas serialisiert wird. Ein unbekannter `kind` in der
 * Puenktlichkeit faellt nicht auf „puenktlich“ zurueck, sondern wird `Unknown`
 * (siehe [toDomain]).
 */
val fahrplanJson: Json =
  Json {
    ignoreUnknownKeys = true
    explicitNulls = false
  }

/**
 * Die Fehlerform der API (`src/lib/http.ts`): `{ "code": …, "message": … }`.
 * Beide Felder optional, weil ein Proxy auch HTML liefern kann.
 */
@Serializable
data class ApiErrorDto(
  val code: String? = null,
  val message: String? = null,
)

/**
 * Puenktlichkeit aus der Wire-Form.
 *
 * Die einzige Stelle, die `Known` erzeugen darf — und sie tut es nur mit einer
 * Zahl und `kind == "known"`. Ein `known` ohne `delayMin`, ein `unknown` mit
 * Zahl und ein fehlendes Feld ergeben `Unknown`. Kein Rueckfall auf 0.
 */
fun PunctualityDto?.toDomain(): Punctuality {
  if (this == null) return Punctuality.Unknown
  val delay = delayMin
  val known = kind?.trim()?.lowercase() == "known"
  return if (known && delay != null) Punctuality.Known(delay) else Punctuality.Unknown
}

fun StopDto.toDomain(): Stop =
  Stop(
    id = id.orEmpty(),
    name = name.orEmpty(),
    fullName = fullName?.takeIf { it.isNotBlank() },
    place = place?.takeIf { it.isNotBlank() },
    coords = coords?.takeIf { it.isNotBlank() },
    modes = modes?.takeIf { it.isNotBlank() },
    kind = StopKind.fromWire(kind),
    quality = quality,
  )

fun List<StopDto>.toDomain(): List<Stop> = map { it.toDomain() }

fun StopsDto.toDomain(): List<Stop> = stops.toDomain()

fun NoticeDto.toDomain(): Notice =
  Notice(
    type = type?.takeIf { it.isNotBlank() },
    title = title.orEmpty(),
    subtitle = subtitle?.takeIf { it.isNotBlank() },
    // Bereits auf dem Server bereinigt; leer heisst "nur Titel".
    html = html.orEmpty(),
    url = url?.takeIf { it.isNotBlank() },
  )

fun StopPointDto.toDomain(): StopPoint =
  StopPoint(
    id = id?.takeIf { it.isNotBlank() },
    name = name.orEmpty(),
    platform = platform?.takeIf { it.isNotBlank() },
    planned = planned?.takeIf { it.isNotBlank() },
    realtime = realtime?.takeIf { it.isNotBlank() },
    date = date?.takeIf { it.isNotBlank() },
    punctuality = punctuality.toDomain(),
    coords = coords?.takeIf { it.isNotBlank() },
    tariffZone = tariffZone?.takeIf { it.isNotBlank() },
    cancelled = cancelled,
  )

fun TripStopDto.toDomain(): TripStop =
  TripStop(
    id = id?.takeIf { it.isNotBlank() },
    name = name.orEmpty(),
    place = place?.takeIf { it.isNotBlank() },
    time = time?.takeIf { it.isNotBlank() },
    delayMin = delayMin,
    skipped = skipped,
    platform = platform?.takeIf { it.isNotBlank() },
    coords = coords?.takeIf { it.isNotBlank() },
    tariffZone = tariffZone?.takeIf { it.isNotBlank() },
  )

fun LegDto.toDomain(): Leg =
  Leg(
    notices = notices.map { it.toDomain() },
    line = line.orEmpty(),
    product = product.orEmpty(),
    symbol = symbol?.takeIf { it.isNotBlank() },
    code = code?.takeIf { it.isNotBlank() },
    destination = destination.orEmpty(),
    durationMin = durationMin ?: 0,
    departure = departure?.toDomain(),
    arrival = arrival?.toDomain(),
    tripKey = tripKey?.takeIf { it.isNotBlank() },
    lineStateless = lineStateless?.takeIf { it.isNotBlank() },
    intermediateStops = intermediateStops.map { it.toDomain() },
    path = path?.takeIf { it.isNotBlank() },
    mot = mot?.takeIf { it.isNotBlank() },
    modeType = modeType?.takeIf { it.isNotBlank() },
  )

fun ConnectionDto.toDomain(): Connection =
  Connection(
    notices = notices.map { it.toDomain() },
    depart = depart?.takeIf { it.isNotBlank() },
    arrive = arrive?.takeIf { it.isNotBlank() },
    duration = duration.orEmpty(),
    interchange = interchange ?: 0,
    legs = legs.map { it.toDomain() },
  )

fun SessionDto.toDomain(): Session? {
  val id = sessionId?.takeIf { it.isNotBlank() } ?: return null
  val request = requestId?.takeIf { it.isNotBlank() } ?: return null
  return Session(sessionId = id, requestId = request)
}

fun ConnectionsResultDto.toDomain(): ConnectionsResult =
  ConnectionsResult(
    origin = origin?.takeIf { it.isNotBlank() },
    destination = destination?.takeIf { it.isNotBlank() },
    connections = connections.map { it.toDomain() },
    warnings = warnings.filter { it.isNotBlank() },
    session = session?.toDomain(),
  )
