package com.fugjoo.fahrplan.data.api.dto

import kotlinx.serialization.Serializable

/**
 * Wire-Form der Puenktlichkeit: `{ "kind": "known", "delayMin": 1 }` oder
 * `{ "kind": "unknown" }`.
 *
 * Beide Felder sind optional, damit eine halbe oder kaputte Aussage nicht die
 * ganze Antwort verwirft. Was daraus wird, entscheidet ausschliesslich
 * [toDomain]: ohne Zahl gibt es kein `Known` — und damit niemals „puenktlich“.
 */
@Serializable
data class PunctualityDto(
  val kind: String? = null,
  val delayMin: Int? = null,
)
