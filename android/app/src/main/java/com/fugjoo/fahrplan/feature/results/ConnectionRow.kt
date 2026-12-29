package com.fugjoo.fahrplan.feature.results

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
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
import com.fugjoo.fahrplan.ui.components.legSpokenLabel
import com.fugjoo.fahrplan.ui.components.spokenDelta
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
 * Sichtbar traegt die Zeile die Informationshierarchie des Webs: erwartete Zeit
 * gross, Planzeit und Abweichung klein, in der Mitte Dauer und Umstiege,
 * darunter die Etappenkette. Fuer Screenreader ist sie dagegen **ein** Knoten
 * mit **einem** Satz: die sichtbaren Texte sind reine Darstellung und werden
 * weder einzeln vorgelesen noch in den Satz gemischt. Das ist die native Form
 * des Web-Musters `aria-hidden` plus eine `sr-only`-Zeile — ohne die
 * Doppelansage, die entsteht, wenn Beschreibung und sichtbarer Text am selben
 * zusammengefassten Knoten haengen.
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
  val spoken =
    spokenConnection(
      connection = connection,
      departure = departure,
      arrival = arrival,
      departureTime = departureTime,
      arrivalTime = arrivalTime,
      otherDate = otherDate,
      interchange = interchange,
    )

  // Der Zeilenknoten traegt genau eine Beschreibung, die Auswahl und die eine
  // Klickaktion. `selectable` bringt Tippen und Rueckmeldung mit und steht VOR
  // dem Leeren, damit die Klickaktion erhalten bleibt; `clearAndSetSemantics`
  // blendet danach die sichtbaren Texte aus dem Baum der Hilfsmittel aus.
  // Beschreibung, Rolle, Auswahl und Aktion stehen in dieser einen Konfiguration
  // ausdruecklich, damit die Zeile nicht von der Reihenfolge der Modifier
  // abhaengt.
  val isSelected = selected
  val click = onClick
  Surface(
    modifier =
      modifier
        .fillMaxWidth()
        .testTag("connection_row")
        .selectable(selected = isSelected, onClick = click)
        .clearAndSetSemantics {
          contentDescription = spoken
          role = Role.Button
          this.selected = isSelected
          onClick {
            click()
            true
          }
        },
    shape = MaterialTheme.shapes.medium,
    color =
      if (isSelected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
    contentColor =
      if (isSelected) MaterialTheme.colorScheme.onPrimaryContainer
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

/**
 * Der eine vorgelesene Satz der Zeile.
 *
 * Reihenfolge wie im Web: Abfahrt, Etappenkette, Dauer, Umstiege, Ankunft,
 * Meldungen. Jeder Baustein kommt aus dem Katalog; verbunden wird mit dem
 * Trenner aus `results_spoken_join`, damit auch die Satzform uebersetzt ist.
 */
@Composable
private fun spokenConnection(
  connection: Connection,
  departure: StopPoint?,
  arrival: StopPoint?,
  departureTime: TimeDisplay,
  arrivalTime: TimeDisplay,
  otherDate: String?,
  interchange: Int,
): String {
  val join = stringResource(R.string.results_spoken_join)
  val parts = mutableListOf<String>()

  parts +=
    timePhrase(
      label = stringResource(R.string.detail_departing),
      display = departureTime,
      punctuality = departure?.punctuality ?: Punctuality.Unknown,
      cancelled = departure?.cancelled == true,
      includePunctuality = true,
      join = join,
    )
  if (otherDate != null && departureTime.hint == TimeHint.NONE) {
    parts += stringResource(R.string.results_other_day, otherDate)
  }
  connection.legs.forEach { leg -> parts += legSpokenLabel(leg) }
  parts += durationSpoken(connection.duration)
  parts += interchangeSpoken(interchange)
  // Die Ankunft wiederholt die Puenktlichkeit nur, wenn sie etwas Neues sagt.
  val arrivalAddsPunctuality =
    arrivalTime.hint != departureTime.hint ||
      (arrivalTime.hint == TimeHint.DELAY && arrivalTime.delayMin != departureTime.delayMin)
  parts +=
    timePhrase(
      label = stringResource(R.string.detail_arriving),
      display = arrivalTime,
      punctuality = arrival?.punctuality ?: Punctuality.Unknown,
      cancelled = arrival?.cancelled == true,
      includePunctuality = arrivalAddsPunctuality,
      join = join,
    )
  if (connection.legs.any { it.notices.isNotEmpty() }) {
    parts += stringResource(R.string.results_notices)
  }
  return parts.filter { it.isNotBlank() }.joinToString(join)
}

/** „Abfahrt 11:36, planmaessig 11:35, Verspaetung 1 Minute“ als ein Baustein. */
@Composable
private fun timePhrase(
  label: String,
  display: TimeDisplay,
  punctuality: Punctuality,
  cancelled: Boolean,
  includePunctuality: Boolean,
  join: String,
): String {
  val time = stringResource(R.string.results_spoken_time, label, display.main)
  if (cancelled) {
    return listOf(time, stringResource(R.string.results_spoken_cancelled)).joinToString(join)
  }
  if (!includePunctuality) return time
  val planned = display.planned?.let { stringResource(R.string.results_spoken_planned, it) }
  val hint =
    when (display.hint) {
      TimeHint.PUNCTUAL -> stringResource(R.string.punctuality_punctual)
      TimeHint.DELAY -> (punctuality as? Punctuality.Known)?.let { spokenDelta(it.delayMin) }
      TimeHint.NONE -> null
    }
  return listOfNotNull(time, planned, hint).joinToString(join)
}

@Composable
private fun interchangeSpoken(interchange: Int): String =
  if (interchange == 0) stringResource(R.string.results_direct)
  else pluralStringResource(R.plurals.results_interchange, interchange, interchange)

/**
 * Die sichtbare Uhrzeit samt Hinweis. Ohne Semantik: vorgelesen wird die Zeile
 * als Ganzes (siehe [spokenConnection]).
 */
@Composable
private fun TimeBlock(
  display: TimeDisplay,
  punctuality: Punctuality,
  cancelled: Boolean,
  otherDate: String?,
  showPunctuality: Boolean,
  modifier: Modifier = Modifier,
  alignEnd: Boolean = false,
) {
  Column(modifier = modifier, horizontalAlignment = if (alignEnd) Alignment.End else Alignment.Start) {
    Text(
      text = display.main,
      style = MaterialTheme.typography.titleLarge,
      fontWeight = FontWeight.Bold,
      maxLines = 1,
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
  Text(
    text = "${durationVisible(duration)} · ${interchangeSpoken(interchange)}",
    modifier = modifier,
    style = MaterialTheme.typography.bodySmall,
    color = MaterialTheme.colorScheme.onSurfaceVariant,
    textAlign = TextAlign.Start,
  )
}

/** Meldungen an der Verbindung: links vom Band, damit die Kette nicht darueber scrollt. */
@Composable
private fun NoticeMark() {
  Text(
    text = "!",
    style = MaterialTheme.typography.bodyMedium,
    fontWeight = FontWeight.Bold,
    color = LocalFahrplanSemanticColors.current.delay,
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

private val ClockDuration = Regex("^(\\d{1,3}):(\\d{2})$")

private data class Duration(val hours: Int, val minutes: Int)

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
