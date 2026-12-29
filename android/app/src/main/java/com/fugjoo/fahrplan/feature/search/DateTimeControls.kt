package com.fugjoo.fahrplan.feature.search

import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/**
 * Datum, Zeit und die Wahl Abfahrt/Ankunft der Suchmaske.
 *
 * Datum und Zeit sind Fahrplanzeit in `Europe/Rome` und werden hier nur
 * angezeigt und gewaehlt, nie umgerechnet. Die Picker sind die Material-Dialoge
 * ([DatePickerDialog], [TimePicker]); die Markenform kommt allein aus dem Theme.
 *
 * Jedes Bedienelement ist mindestens 48 dp hoch. Die Datums- und Zeitwahl
 * tragen einen Vorlesetext mit Wert und Zweck ("Datum ändern: …"), damit die
 * Zahl allein nicht als Raetsel angesagt wird.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateTimeControls(
  date: LocalDate,
  time: LocalTime,
  arrival: Boolean,
  onChange: (LocalDate, LocalTime, Boolean) -> Unit,
  modifier: Modifier = Modifier,
) {
  var showDatePicker by remember { mutableStateOf(false) }
  var showTimePicker by remember { mutableStateOf(false) }

  // LocalConfiguration statt LocalContext: eine Sprach- oder Groessenaenderung
  // muss die Komposition neu ausloesen, sonst bliebe das Datumsformat stehen.
  val locale = LocalConfiguration.current.locales[0]
  val dateText = date.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(locale))
  val timeText = time.format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withLocale(locale))
  val changeDateLabel = stringResource(R.string.search_change_date, dateText)
  val changeTimeLabel = stringResource(R.string.search_change_time, timeText)
  val timeLabel = stringResource(if (arrival) R.string.search_arrival_time else R.string.search_departure_time)

  Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
          text = stringResource(R.string.search_date),
          style = MaterialTheme.typography.labelMedium,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        OutlinedButton(
          onClick = { showDatePicker = true },
          modifier =
            Modifier.fillMaxWidth().heightIn(min = 48.dp).clearAndSetSemantics {
              // Ein Knoten, eine Ansage: Wert und Zweck stehen zusammen im
              // Vorlesetext, der sichtbare Text wird nicht zusaetzlich
              // vorgelesen. Die Aktion bleibt fuer TalkBack bedienbar.
              this.contentDescription = changeDateLabel
              this.role = Role.Button
              this.testTag = "search_date"
              onClick {
                showDatePicker = true
                true
              }
            },
        ) {
          Text(text = dateText, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
      }
      Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
          text = timeLabel,
          style = MaterialTheme.typography.labelMedium,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        OutlinedButton(
          onClick = { showTimePicker = true },
          modifier =
            Modifier.fillMaxWidth().heightIn(min = 48.dp).clearAndSetSemantics {
              this.contentDescription = changeTimeLabel
              this.role = Role.Button
              this.testTag = "search_time"
              onClick {
                showTimePicker = true
                true
              }
            },
        ) {
          Text(text = timeText, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
      }
    }

    SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
      SegmentedButton(
        selected = !arrival,
        onClick = { onChange(date, time, false) },
        shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
        modifier = Modifier.heightIn(min = 48.dp),
      ) {
        Text(stringResource(R.string.search_departure))
      }
      SegmentedButton(
        selected = arrival,
        onClick = { onChange(date, time, true) },
        shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
        modifier = Modifier.heightIn(min = 48.dp),
      ) {
        Text(stringResource(R.string.search_arrival))
      }
    }
  }

  if (showDatePicker) {
    FahrplanDatePickerDialog(
      initial = date,
      onDismiss = { showDatePicker = false },
      onConfirm = { picked ->
        showDatePicker = false
        onChange(picked, time, arrival)
      },
    )
  }

  if (showTimePicker) {
    FahrplanTimePickerDialog(
      initial = time,
      onDismiss = { showTimePicker = false },
      onConfirm = { picked ->
        showTimePicker = false
        onChange(date, picked, arrival)
      },
    )
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FahrplanDatePickerDialog(
  initial: LocalDate,
  onDismiss: () -> Unit,
  onConfirm: (LocalDate) -> Unit,
) {
  // Der Material-Picker rechnet in UTC-Millis; die Umrechnung bleibt deshalb in
  // UTC und fasst nie die Geraetezone an.
  val state =
    rememberDatePickerState(
      initialSelectedDateMillis = initial.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
    )

  DatePickerDialog(
    onDismissRequest = onDismiss,
    confirmButton = {
      TextButton(
        onClick = {
          val millis = state.selectedDateMillis
          if (millis == null) {
            onDismiss()
          } else {
            onConfirm(Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate())
          }
        }
      ) {
        Text(stringResource(R.string.action_ok))
      }
    },
    dismissButton = {
      TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) }
    },
  ) {
    DatePicker(state = state)
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FahrplanTimePickerDialog(
  initial: LocalTime,
  onDismiss: () -> Unit,
  onConfirm: (LocalTime) -> Unit,
) {
  val state =
    rememberTimePickerState(
      initialHour = initial.hour,
      initialMinute = initial.minute,
      is24Hour = DateFormat.is24HourFormat(LocalContext.current),
    )

  AlertDialog(
    onDismissRequest = onDismiss,
    confirmButton = {
      TextButton(onClick = { onConfirm(LocalTime.of(state.hour, state.minute)) }) {
        Text(stringResource(R.string.action_ok))
      }
    },
    dismissButton = {
      TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) }
    },
    text = {
      Column(modifier = Modifier.padding(top = 8.dp)) { TimePicker(state = state) }
    },
  )
}
