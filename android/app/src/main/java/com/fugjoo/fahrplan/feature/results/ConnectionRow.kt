package com.fugjoo.fahrplan.feature.results

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.StopPoint
import com.fugjoo.fahrplan.domain.rule.TimeDisplay
import com.fugjoo.fahrplan.domain.rule.TimeHint
import com.fugjoo.fahrplan.domain.rule.countInterchanges
import com.fugjoo.fahrplan.domain.rule.timeDisplay
import com.fugjoo.fahrplan.ui.components.LineBadge
import com.fugjoo.fahrplan.ui.components.PunctualityLabel
import com.fugjoo.fahrplan.ui.theme.LocalFahrplanSemanticColors
import java.time.LocalDate
import java.util.Locale

/**
 * Eine Verbindung in der Ergebnisliste.
 *
 * Die Zeile ist **ein** Klickziel: ein Tipp irgendwo waehlt die Verbindung und
 * oeffnet spaeter die Details. Der frueher schmale Pfeil als zweites Ziel war
 * im Web die haeufigste Fehlbedienung und fehlt hier von Anfang an.
 *
 * Die Informationshierarchie folgt dem Web: erwartete Zeit gross, Planzeit
 * und Abweichung klein, in der Mitte Dauer und Umstiege, darunter die
 * Etappenkette. „Puenktlich“ steht hoechstens einmal pro Zeile.
 */
@Composable
fun ConnectionRow(
  connection: Connection,
  selected: Boolean,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
  requestedDate: LocalDate? = null,
) {
  val first: Leg? = connection.legs.firstOrNull()
  val last: Leg? = connection.legs.lastOrNull()
  val departure: StopPoint? = first?.departure
  val arrival: StopPoint? = last?.arrival

  // Die Verbindung traegt Zeiten auch dann, wenn eine Etappe sie nicht hat.
  val departureTime =
    timeDisplay(
      planned = departure?.planned ?: connection.depart,
      realtime = departure?.realtime ?: connection.depart,
      punctuality = departure?.punctuality ?: Punctuality.Unknown,
    )
  val arrivalTime =
    timeDisplay(
      planned = arrival?.planned ?: connection.arrive,
      realtime = arrival?.realtime ?: connection.arrive,
      punctuality = arrival?.punctuality ?: Punctuality.Unknown,
    )
  val interchange = countInterchanges(connection.legs)
  val otherDate = otherDateLabel(departure?.date, requestedDate)

  Surface(
    selected = selected,
    onClick = onClick,
    modifier = modifier.fillMaxWidth().testTag("connection_row"),
    shape = MaterialTheme.shapes.medium,
    color =
      if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
    contentColor =
      if (selected) MaterialTheme.colorScheme.onPrimaryContainer
      else MaterialTheme.colorScheme.onSurface,
  ) {
    Column(
      modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
      verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      Row(verticalAlignment = Alignment.Top) {
        TimeBlock(
          display = departureTime,
          punctuality = departure?.punctuality ?: Punctuality.Unknown,
          cancelled = departure?.cancelled == true,
          otherDate = otherDate,
          departing = true,
          showPunctuality = departureTime.hint != TimeHint.NONE,
        )
        MiddleBlock(
          duration = connection.duration,
          interchange = interchange,
          modifier = Modifier.weight(1f).padding(horizontal = 8.dp),
        )
        TimeBlock(
          display = arrivalTime,
          punctuality = arrival?.punctuality ?: Punctuality.Unknown,
          cancelled = arrival?.cancelled == true,
          otherDate = null,
          departing = false,
          // Eine Verspaetung bei der Ankunft ist immer eine Nachricht,
          // „puenktlich“ nur, wenn die Abfahrt es nicht schon sagt.
          showPunctuality =
            arrivalTime.hint == TimeHint.DELAY ||
              (arrivalTime.hint == TimeHint.PUNCTUAL && departureTime.hint != TimeHint.PUNCTUAL),
          alignEnd = true,
        )
      }
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        if (connection.legs.any { it.notices.isNotEmpty() }) {
          NoticeMark()
        }
        LegChain(legs = connection.legs, modifier = Modifier.weight(1f))
      }
    }
  }
}

@Composable
private fun TimeBlock(
  display: TimeDisplay,
  punctuality: Punctuality,
  cancelled: Boolean,
  otherDate: String?,
  departing: Boolean,
  showPunctuality: Boolean,
  modifier: Modifier = Modifier,
  alignEnd: Boolean = false,
) {
  val spoken = spokenTime(display.main, departing)
  Column(modifier = modifier, horizontalAlignment = if (alignEnd) Alignment.End else Alignment.Start) {
    Text(
      text = display.main,
      style = MaterialTheme.typography.titleLarge,
      fontWeight = FontWeight.Bold,
      maxLines = 1,
      // TalkBack hoert „Abfahrt 11:36“, nicht die nackte Zahl.
      modifier = Modifier.semantics { contentDescription = spoken },
    )
    // Feste Mindesthoehe: ohne Hinweis schrumpft die Zeile sonst und die
    // Kette sitzt in jeder Zeile woanders.
    Column(
      modifier = Modifier.heightIn(min = 16.dp).padding(top = 2.dp),
      horizontalAlignment = if (alignEnd) Alignment.End else Alignment.Start,
    ) {
      when {
        showPunctuality ->
          PunctualityLabel(
            punctuality = punctuality,
            planned = display.planned,
            cancelled = cancelled,
          )
        otherDate != null && display.hint == TimeHint.NONE ->
          Text(
            text = stringResource(R.string.results_other_day, otherDate),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
      }
    }
  }
}

@Composable
private fun MiddleBlock(duration: String, interchange: Int, modifier: Modifier = Modifier) {
  val durationText = durationVisible(duration)
  val interchangeText =
    if (interchange == 0) stringResource(R.string.results_direct)
    else pluralStringResource(R.plurals.results_interchange, interchange, interchange)
  val spokenDuration = durationSpoken(duration)
  Text(
    text = "$durationText · $interchangeText",
    modifier = modifier.semantics { contentDescription = "$spokenDuration, $interchangeText" },
    style = MaterialTheme.typography.bodySmall,
    color = MaterialTheme.colorScheme.onSurfaceVariant,
    textAlign = TextAlign.Start,
  )
}

/** Meldungen an der Verbindung: links vom Band, damit die Kette nicht darueber scrollt. */
@Composable
private fun NoticeMark() {
  val label = stringResource(R.string.results_notices)
  Text(
    text = "!",
    style = MaterialTheme.typography.bodyMedium,
    fontWeight = FontWeight.Bold,
    color = LocalFahrplanSemanticColors.current.delay,
    modifier = Modifier.semantics { contentDescription = label },
  )
}

/**
 * Die Etappenkette. Sie scrollt waagerecht, statt abgeschnitten zu werden, und
 * beginnt links: der erste Badge ist immer im Bild, auch wenn die Kette
 * breiter ist als die Zeile.
 */
@Composable
private fun LegChain(legs: List<Leg>, modifier: Modifier = Modifier) {
  Row(
    modifier = modifier.testTag("leg_chain").horizontalScroll(rememberScrollState()),
    horizontalArrangement = Arrangement.spacedBy(6.dp),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    legs.forEach { leg -> LineBadge(leg = leg) }
  }
}

// --- Anzeige der Dauer ------------------------------------------------------

private val ClockTime = Regex("^\\d{1,2}:\\d{2}$")

private data class Duration(val hours: Int, val minutes: Int)

private val ClockDuration = Regex("^(\\d{1,3}):(\\d{2})$")

private fun duration(value: String): Duration? {
  val match = ClockDuration.find(value.trim()) ?: return null
  val hours = match.groupValues[1].toIntOrNull() ?: return null
  val minutes = match.groupValues[2].toIntOrNull() ?: return null
  return Duration(hours, minutes)
}

/** Wie im Web: ab einer Stunde „1:41 h“, darunter „39 min“. */
private fun durationVisible(value: String): String {
  val parts = duration(value) ?: return value
  return if (parts.hours > 0) {
    "${parts.hours}:${parts.minutes.toString().padStart(2, '0')} h"
  } else {
    "${parts.minutes} min"
  }
}

/** Vorgelesen ausgeschrieben: „39 Minuten“, nicht „9 Uhr 39“. */
@Composable
private fun durationSpoken(value: String): String {
  val parts = duration(value) ?: return value
  val minutes = pluralStringResource(R.plurals.duration_minutes, parts.minutes, parts.minutes)
  if (parts.hours == 0) return minutes
  val hours = pluralStringResource(R.plurals.duration_hours, parts.hours, parts.hours)
  return if (parts.minutes == 0) hours else stringResource(R.string.duration_hours_minutes, hours, minutes)
}

@Composable
private fun spokenTime(main: String, departing: Boolean): String {
  if (!ClockTime.matches(main)) return main
  val prefix = stringResource(if (departing) R.string.detail_departing else R.string.detail_arriving)
  return "$prefix $main"
}

/**
 * „30.12“ fuer einen Halt an einem anderen Tag als dem gesuchten. Leer, wenn
 * das Datum fehlt, unlesbar ist oder zur Anfrage passt.
 */
private fun otherDateLabel(date: String?, requested: LocalDate?): String? {
  if (date == null || requested == null) return null
  val parsed = runCatching { LocalDate.parse(date) }.getOrNull() ?: return null
  if (parsed == requested) return null
  return String.format(Locale.ROOT, "%02d.%02d", parsed.dayOfMonth, parsed.monthValue)
}
