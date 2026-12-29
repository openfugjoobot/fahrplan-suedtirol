package com.fugjoo.fahrplan.feature.search

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.feature.timetable.SearchFormState
import com.fugjoo.fahrplan.feature.timetable.StopField
import com.fugjoo.fahrplan.feature.timetable.TimetableUiState
import com.fugjoo.fahrplan.feature.timetable.TimetableViewModel
import com.fugjoo.fahrplan.ui.components.text
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import java.time.LocalDate
import java.time.LocalTime

/**
 * Die geoeffnete Suche: Start, Ziel, Datum, Zeit und die Suchaktion.
 *
 * Zustandslos — jeder Text, jede Trefferliste und jede Meldung kommt aus
 * [state]; die Rueckrufe gehen an das ViewModel. Fokus und Tippen sind getrennt
 * ([onFieldFocused] vs. [onQueryChange]), weil Fokussieren allein weder eine
 * Anfrage startet noch eine gewaehlte Haltestelle loeschen darf.
 *
 * Der Inhalt scrollt und weicht der Tastatur (`imePadding`). Damit bleibt die
 * Suchaktion auch bei 1,5-facher Schrift und langen italienischen Ortsnamen
 * erreichbar, ohne dass ein festes Mass sie abschneidet.
 */
@Composable
fun SearchScreen(
  state: TimetableUiState,
  onQueryChange: (StopField, String) -> Unit,
  onFieldFocused: (StopField) -> Unit,
  onFieldBlurred: (StopField) -> Unit,
  onStopSelected: (StopField, Stop) -> Unit,
  onDateTimeChange: (LocalDate, LocalTime, Boolean) -> Unit,
  onSubmit: () -> Unit,
  onBack: () -> Unit,
  modifier: Modifier = Modifier,
) {
  val focusManager = LocalFocusManager.current
  val scrollState = rememberScrollState()

  val searchingText = stringResource(R.string.search_searching)
  val minCharsText = stringResource(R.string.search_min_chars, TimetableViewModel.MIN_QUERY_LENGTH)
  val noStopText = stringResource(R.string.search_no_stop_found)
  val errorText = state.error?.text()

  fun valueOf(field: StopField): String =
    if (state.activeField == field) {
      state.draftQuery
    } else {
      when (field) {
        StopField.START -> state.form.from?.displayName.orEmpty()
        StopField.DESTINATION -> state.form.to?.displayName.orEmpty()
      }
    }

  fun supportingTextFor(field: StopField): String? {
    if (state.activeField != field) return null
    errorText?.let {
      return it
    }
    if (state.stopLoading) return searchingText
    val selectedName =
      when (field) {
        StopField.START -> state.form.from?.displayName
        StopField.DESTINATION -> state.form.to?.displayName
      }
    // Der Fokus auf eine gefuellte Haltestelle ist kein Tippen: der Entwurf
    // traegt ihren Namen, das ist kein "nichts gefunden".
    if (selectedName != null && state.draftQuery == selectedName) return null
    val trimmed = state.draftQuery.trim()
    return when {
      trimmed.isEmpty() -> null
      trimmed.length < TimetableViewModel.MIN_QUERY_LENGTH -> minCharsText
      state.suggestions.isEmpty() -> noStopText
      else -> null
    }
  }

  Column(
    modifier =
      modifier
        .fillMaxSize()
        .imePadding()
        .verticalScroll(scrollState)
        .testTag("search_screen")
        .padding(horizontal = 16.dp, vertical = 12.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      IconButton(
        onClick = onBack,
        modifier = Modifier.size(48.dp).testTag("search_back"),
      ) {
        Icon(
          painter = painterResource(R.drawable.ic_arrow_back),
          contentDescription = stringResource(R.string.action_back),
        )
      }
      Text(
        text = stringResource(R.string.search_title),
        style = MaterialTheme.typography.headlineSmall,
        modifier = Modifier.weight(1f).semantics { heading() },
      )
    }

    StopSearchField(
      field = StopField.START,
      label = stringResource(R.string.search_from),
      placeholder = stringResource(R.string.search_from_placeholder),
      value = valueOf(StopField.START),
      loading = state.activeField == StopField.START && state.stopLoading,
      expanded = state.activeField == StopField.START && state.suggestions.isNotEmpty(),
      suggestions = state.suggestions,
      supportingText = supportingTextFor(StopField.START),
      isError = state.activeField == StopField.START && errorText != null,
      imeAction = ImeAction.Next,
      onValueChange = { onQueryChange(StopField.START, it) },
      onFocus = { onFieldFocused(StopField.START) },
      onBlur = { onFieldBlurred(StopField.START) },
      onImeAction = { focusManager.moveFocus(FocusDirection.Down) },
      onStopSelected = { onStopSelected(StopField.START, it) },
    )

    StopSearchField(
      field = StopField.DESTINATION,
      label = stringResource(R.string.search_to),
      placeholder = stringResource(R.string.search_to_placeholder),
      value = valueOf(StopField.DESTINATION),
      loading = state.activeField == StopField.DESTINATION && state.stopLoading,
      expanded = state.activeField == StopField.DESTINATION && state.suggestions.isNotEmpty(),
      suggestions = state.suggestions,
      supportingText = supportingTextFor(StopField.DESTINATION),
      isError = state.activeField == StopField.DESTINATION && errorText != null,
      imeAction = ImeAction.Search,
      onValueChange = { onQueryChange(StopField.DESTINATION, it) },
      onFocus = { onFieldFocused(StopField.DESTINATION) },
      onBlur = { onFieldBlurred(StopField.DESTINATION) },
      onImeAction = onSubmit,
      onStopSelected = { onStopSelected(StopField.DESTINATION, it) },
    )

    DateTimeControls(
      date = state.form.date,
      time = state.form.time,
      arrival = state.form.arrival,
      onChange = onDateTimeChange,
    )

    if (errorText != null && state.activeField == null) {
      Text(
        text = errorText,
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.error,
        modifier =
          Modifier.fillMaxWidth()
            .testTag("search_error")
            .semantics { liveRegion = LiveRegionMode.Assertive },
      )
    }

    if (state.connectionLoading) {
      LinearProgressIndicator(
        modifier = Modifier.fillMaxWidth().testTag("search_loading"),
      )
    }

    Button(
      onClick = onSubmit,
      enabled = state.form.from != null && state.form.to != null && !state.connectionLoading,
      modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("search_submit"),
    ) {
      Text(
        text = stringResource(R.string.search_submit),
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
      )
    }
  }
}

@Preview(showBackground = true, widthDp = 411)
@Composable
private fun SearchScreenPreview() {
  FahrplanTheme {
    SearchScreen(
      state =
        TimetableUiState(
          form =
            SearchFormState(
              date = LocalDate.of(2026, 12, 29),
              time = LocalTime.of(9, 5),
            )
        ),
      onQueryChange = { _, _ -> },
      onFieldFocused = {},
      onFieldBlurred = {},
      onStopSelected = { _, _ -> },
      onDateTimeChange = { _, _, _ -> },
      onSubmit = {},
      onBack = {},
    )
  }
}
