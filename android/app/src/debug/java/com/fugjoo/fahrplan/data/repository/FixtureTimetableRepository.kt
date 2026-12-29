package com.fugjoo.fahrplan.data.repository

import android.content.Context
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.data.api.dto.ConnectionsResultDto
import com.fugjoo.fahrplan.data.api.dto.StopsDto
import com.fugjoo.fahrplan.data.api.dto.fahrplanJson
import com.fugjoo.fahrplan.data.api.dto.toDomain
import com.fugjoo.fahrplan.domain.TimetableRepository
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject

/**
 * Die Debug-Variante: dieselbe Schnittstelle, aber die Daten kommen aus den
 * gebuendelten Vertragsdateien unter `res/raw` — bytegleiche Kopien von
 * `contracts/fixtures/` (`npm run sync:contract-fixtures`).
 *
 * Warum: der Prototyp muss auf jedem Geraet und ohne Netz denselben Ablauf
 * zeigen, und kein Test darf gegen EFA oder die Produktion schreiben. Die
 * Dateien werden beim ersten Zugriff gelesen und dann gehalten; es gibt keine
 * kuenstliche Verzoegerung, damit Tests nicht warten.
 *
 * Die Vertragsdatei ist deutsch (EFA hat keine englischen Daten). [locale]
 * aendert deshalb die Namen nicht — das ist fuer die Demo bewusst und nicht der
 * Vertrag; der echte Client holt die Sprache ueber die API.
 */
class FixtureTimetableRepository
@Inject
constructor(
  @ApplicationContext private val context: Context,
) : TimetableRepository {

  private val bundledConnections: ConnectionsResult by lazy {
    fahrplanJson
      .decodeFromString<ConnectionsResultDto>(readRaw(R.raw.connections_ok))
      .toDomain()
  }

  private val bundledStops: List<Stop> by lazy {
    fahrplanJson.decodeFromString<StopsDto>(readRaw(R.raw.stops_ok)).toDomain()
  }

  override suspend fun findStops(query: String, locale: AppLocale): List<Stop> {
    // Debug antwortet mit einer leeren Liste, nicht mit 400: hier gibt es kein
    // Netz und in der Demo keinen Fehlerdialog. Die API tut das Gegenteil
    // (siehe `TimetableRepository.findStops`); die UI haelt die Untergrenze ein.
    val needle = query.trim().lowercase()
    if (needle.length < MIN_QUERY_LENGTH) return emptyList()
    return bundledStops.filter { stop ->
      stop.name.lowercase().contains(needle) ||
        stop.fullName?.lowercase()?.contains(needle) == true ||
        stop.id == needle
    }
  }

  override suspend fun searchConnections(request: SearchRequest): ConnectionsResult = bundledConnections

  private fun readRaw(id: Int): String =
    context.resources.openRawResource(id).bufferedReader().use { it.readText() }

  companion object {
    /**
     * Untergrenze der Haltestellensuche. Darunter antwortet die API mit HTTP 400
     * `bad_request`, diese Fixture mit einer leeren Liste.
     */
    const val MIN_QUERY_LENGTH = 3
  }
}
