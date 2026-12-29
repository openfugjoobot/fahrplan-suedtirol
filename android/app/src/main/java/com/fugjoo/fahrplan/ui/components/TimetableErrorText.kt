package com.fugjoo.fahrplan.ui.components

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.feature.timetable.TimetableError
import com.fugjoo.fahrplan.feature.timetable.TimetableErrorKind

/**
 * Der Text eines Fehlers in der aktuellen Sprache.
 *
 * Ein bereits lokalisierter Servertext gewinnt, weil er den Grund kennt; sonst
 * kommt der Satz aus `strings.xml`. Damit steht jede der fuenf Meldungen genau
 * einmal im Katalog und folgt der Sprache des Geraets — auch dann, wenn das
 * ViewModel aus Task 4 nur eine Fehlerart beitraegt.
 */
@Composable
fun TimetableError.text(): String {
  val fallback = stringResource(kind.textRes())
  return serverMessage ?: fallback
}

@StringRes
internal fun TimetableErrorKind.textRes(): Int =
  when (this) {
    TimetableErrorKind.TIMEOUT -> R.string.error_timeout
    TimetableErrorKind.UNAVAILABLE -> R.string.error_unavailable
    TimetableErrorKind.REJECTED -> R.string.error_rejected
    TimetableErrorKind.BAD_REQUEST -> R.string.error_bad_request
    TimetableErrorKind.UNEXPECTED -> R.string.error_unexpected
  }
