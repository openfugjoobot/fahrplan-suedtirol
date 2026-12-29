package com.fugjoo.fahrplan.feature.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Notice
import com.fugjoo.fahrplan.domain.model.StopPoint
import com.fugjoo.fahrplan.domain.model.TripStop
import com.fugjoo.fahrplan.domain.rule.timeDisplay
import com.fugjoo.fahrplan.ui.components.LineBadge
import com.fugjoo.fahrplan.ui.components.PunctualityLabel
import com.fugjoo.fahrplan.ui.components.SanitizedHtmlText

/**
 * Die Verbindungsdetails: die ganze Fahrt, nicht nur die Zeile.
 *
 * Gezeigt wird, was EFA wirklich liefert — Etappen, Zwischenhalte, Steige,
 * Puenktlichkeit, Meldungen und Ausfaelle. Gezeigt wird **nicht**: Tarif,
 * Fahrtbegleiter oder irgendein Knopf. Das Detail ist eine Anzeige; die
 * einzige moegliche Aktion ist der Zurueck-Pfeil auf kompakter Breite
 * ([onBack]). Auf erweiterter Breite steht die Liste daneben, dort kommt
 * `onBack = null` und der System-Zurueck schliesst die rechte Flaeche.
 *
 * Meldungs-HTML laeuft ausschliesslich durch [SanitizedHtmlText]; es gibt
 * keine WebView und keinen zweiten Renderer. Links oeffnen den Browser.
 *
 * Die Etappe mit `cancelled` an einem Halt sagt „faellt aus“ statt einer
 * Puenktlichkeit — die Union kennt fuer einen Ausfall keine Prognose.
 */
@Composable
fun ConnectionDetail(
  connection: Connection,
  modifier: Modifier = Modifier,
  onBack: (() -> Unit)? = null,
) {
  Column(
    modifier =
      modifier
        .fillMaxSize()
        .verticalScroll(rememberScrollState())
        .testTag("connection_detail")
        .padding(horizontal = 16.dp, vertical = 8.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    DetailHeader(connection = connection, onBack = onBack)

    if (connection.notices.isNotEmpty()) {
      NoticeGroup(notices = connection.notices)
    }

    connection.legs.forEach { leg -> LegBlock(leg = leg) }
  }
}

@Composable
private fun DetailHeader(connection: Connection, onBack: (() -> Unit)?) {
  Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
    if (onBack != null) {
      IconButton(onClick = onBack, modifier = Modifier.size(48.dp).testTag("detail_back")) {
        Icon(
          painter = painterResource(R.drawable.ic_arrow_back),
          contentDescription = stringResource(R.string.action_back),
        )
      }
    }
    Column(modifier = Modifier.weight(1f)) {
      Text(
        text = stringResource(R.string.detail_title),
        style = MaterialTheme.typography.titleLarge,
        modifier = Modifier.semantics { heading() },
      )
      val connectionTimes = listOfNotNull(connection.depart, connection.arrive).joinToString(" – ")
      if (connectionTimes.isNotEmpty()) {
        Text(
          text = connectionTimes,
          style = MaterialTheme.typography.titleMedium,
          fontWeight = FontWeight.SemiBold,
        )
      }
    }
  }
}

@Composable
private fun LegBlock(leg: Leg) {
  Column(
    modifier = Modifier.fillMaxWidth().testTag("detail_leg"),
    verticalArrangement = Arrangement.spacedBy(8.dp),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      LineBadge(leg = leg)
      Column(modifier = Modifier.weight(1f)) {
        Text(text = leg.product, style = MaterialTheme.typography.titleSmall)
        Text(
          text = stringResource(R.string.detail_towards, leg.destination),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
    }

    StopRow(label = stringResource(R.string.detail_departing), stop = leg.departure)

    if (leg.intermediateStops.isNotEmpty()) {
      Text(
        text = stringResource(R.string.detail_stops),
        style = MaterialTheme.typography.titleSmall,
        modifier = Modifier.semantics { heading() }.testTag("detail_stops"),
      )
      leg.intermediateStops.forEach { stop -> IntermediateStopRow(stop = stop) }
    }

    StopRow(label = stringResource(R.string.detail_arriving), stop = leg.arrival)

    if (leg.notices.isNotEmpty()) {
      NoticeGroup(notices = leg.notices)
    }
  }
}

@Composable
private fun StopRow(label: String, stop: StopPoint?) {
  if (stop == null) return
  val display =
    timeDisplay(planned = stop.planned, realtime = stop.realtime, punctuality = stop.punctuality)

  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
      Text(
        text = label,
        style = MaterialTheme.typography.labelMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      Text(text = stop.name, style = MaterialTheme.typography.bodyMedium)
      if (stop.platform != null) {
        Text(
          text = stringResource(R.string.detail_platform, stop.platform),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          modifier = Modifier.testTag("detail_platform"),
        )
      }
    }
    Column(horizontalAlignment = Alignment.End) {
      Text(
        text = display.main,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
      )
      if (stop.cancelled) {
        Text(
          text = stringResource(R.string.detail_cancelled),
          style = MaterialTheme.typography.bodySmall,
          fontWeight = FontWeight.Bold,
          color = MaterialTheme.colorScheme.error,
          modifier = Modifier.testTag("detail_cancelled"),
        )
      } else {
        PunctualityLabel(
          punctuality = stop.punctuality,
          planned = display.planned,
          cancelled = false,
        )
      }
    }
  }
}

@Composable
private fun IntermediateStopRow(stop: TripStop) {
  Row(
    modifier = Modifier.fillMaxWidth().testTag("detail_intermediate_stop"),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
    verticalAlignment = Alignment.Top,
  ) {
    Text(
      text = stop.time ?: "–",
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
      Text(text = stop.name, style = MaterialTheme.typography.bodyMedium)
      if (stop.skipped) {
        Text(
          text = stringResource(R.string.detail_skipped),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.error,
        )
      }
    }
    if (stop.platform != null) {
      Text(
        text = stringResource(R.string.detail_platform, stop.platform),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
}

@Composable
private fun NoticeGroup(notices: List<Notice>) {
  Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Text(
      text = stringResource(R.string.detail_notices),
      style = MaterialTheme.typography.titleSmall,
      modifier = Modifier.semantics { heading() },
    )
    notices.forEach { notice -> NoticeBlock(notice = notice) }
  }
}

@Composable
private fun NoticeBlock(notice: Notice) {
  Column(
    modifier = Modifier.fillMaxWidth().testTag("detail_notice"),
    verticalArrangement = Arrangement.spacedBy(2.dp),
  ) {
    Text(text = notice.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
    if (notice.subtitle != null) {
      Text(
        text = notice.subtitle,
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
    if (notice.html.isNotBlank()) {
      SanitizedHtmlText(
        html = notice.html,
        modifier = Modifier.testTag("detail_notice_html"),
        style = MaterialTheme.typography.bodyMedium,
      )
    }
  }
}
