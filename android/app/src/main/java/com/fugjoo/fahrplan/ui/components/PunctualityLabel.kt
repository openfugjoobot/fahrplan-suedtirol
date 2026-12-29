package com.fugjoo.fahrplan.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.ui.theme.LocalFahrplanSemanticColors

/**
 * Die zweite Zeile unter einer Uhrzeit: „puenktlich“, Planzeit plus
 * Abweichung oder — wenn keine Prognose vorliegt — „keine Echtzeit“.
 *
 * Die Union ist die einzige Wahrheit: [Punctuality.Unknown] wird nie gruen.
 * Eine ausgefallene Fahrt zeigt weder „puenktlich“ noch „+N“; der Ausfall
 * steht an anderer Stelle, ein Widerspruch hier waere schlimmer als Schweigen.
 *
 * [planned] erscheint nur neben einer Abweichung; ohne sie stuende dieselbe
 * Uhrzeit zweimal untereinander.
 */
@Composable
fun PunctualityLabel(
  punctuality: Punctuality,
  modifier: Modifier = Modifier,
  planned: String? = null,
  cancelled: Boolean = false,
) {
  if (cancelled) return
  val colors = LocalFahrplanSemanticColors.current

  when (punctuality) {
    Punctuality.Unknown ->
      Text(
        text = stringResource(R.string.punctuality_no_realtime),
        modifier = modifier,
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )

    is Punctuality.Known ->
      if (punctuality.delayMin == 0) {
        Text(
          text = stringResource(R.string.punctuality_punctual),
          modifier = modifier,
          style = MaterialTheme.typography.bodySmall,
          fontWeight = FontWeight.SemiBold,
          color = colors.ok,
        )
      } else {
        val spoken = spokenDelta(punctuality.delayMin)
        Row(
          modifier = modifier,
          horizontalArrangement = Arrangement.spacedBy(4.dp),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          if (planned != null) {
            Text(
              text = planned,
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
          Text(
            text = signedDelta(punctuality.delayMin),
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.Bold,
            color = colors.delay,
            // Sichtbar steht „+7“, vorgelesen „Verspaetung 7 Minuten“.
            modifier = Modifier.semantics { contentDescription = spoken },
          )
        }
      }
  }
}

/** „+7“ bzw. „-3“ — das Vorzeichen ist die Information, nicht die Farbe. */
internal fun signedDelta(delayMin: Int): String =
  if (delayMin > 0) "+$delayMin" else delayMin.toString()

@Composable
private fun spokenDelta(delayMin: Int): String =
  if (delayMin > 0) {
    pluralStringResource(R.plurals.results_delay, delayMin, delayMin)
  } else {
    pluralStringResource(R.plurals.punctuality_early, -delayMin, -delayMin)
  }
