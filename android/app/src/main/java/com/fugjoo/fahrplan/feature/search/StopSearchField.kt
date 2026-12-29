package com.fugjoo.fahrplan.feature.search

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.FocusInteraction
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.feature.timetable.StopField
import kotlinx.coroutines.flow.collect

/** Testmarke des Eingabefelds; dieselbe Regel wie in `SearchScreenTest`. */
internal fun StopField.fieldTag(): String = "field_${name.lowercase()}"

internal fun StopField.suggestionsTag(): String = "suggestions_${name.lowercase()}"

/**
 * Ein Start- oder Zielfeld mit Vorschlagsliste.
 *
 * Der Fokus ist ein eigenes Ereignis ([onFocus], [onBlur]); erst [onValueChange]
 * meldet einen echten Text. Das Feld haelt keinen eigenen Zustand: Text, Liste
 * und Meldungen kommen aus [TimetableUiState][com.fugjoo.fahrplan.feature.timetable.TimetableUiState].
 *
 * [expanded] entscheidet, ob die Vorschlaege sichtbar sind. Fokus allein
 * oeffnet daher keine leere Liste; sie erscheint nur, wenn der Zustand Treffer
 * fuer dieses Feld hat. Lange Namen kuerzen mit Auslassung in der Zeile, der
 * volle Name steht im Vorlesetext.
 */
@Composable
fun StopSearchField(
  field: StopField,
  label: String,
  placeholder: String,
  value: String,
  loading: Boolean,
  expanded: Boolean,
  suggestions: List<Stop>,
  supportingText: String?,
  isError: Boolean,
  imeAction: ImeAction,
  onValueChange: (String) -> Unit,
  onFocus: () -> Unit,
  onBlur: () -> Unit,
  onImeAction: () -> Unit,
  onStopSelected: (Stop) -> Unit,
  modifier: Modifier = Modifier,
) {
  val interactionSource = remember { MutableInteractionSource() }
  val suggestionsLabel = stringResource(R.string.search_suggestions)

  // Interaktionen statt onFocusChanged: das Textfeld focusiert intern, der
  // aeussere Modifier saehe die Ereignisse sonst nicht.
  LaunchedEffect(interactionSource) {
    interactionSource.interactions.collect { interaction ->
      when (interaction) {
        is FocusInteraction.Focus -> onFocus()
        is FocusInteraction.Unfocus -> onBlur()
      }
    }
  }

  Column(modifier = modifier.fillMaxWidth()) {
    OutlinedTextField(
      value = value,
      onValueChange = onValueChange,
      modifier = Modifier.fillMaxWidth().testTag(field.fieldTag()),
      label = { Text(label) },
      placeholder = { Text(placeholder) },
      singleLine = true,
      isError = isError,
      supportingText = supportingText?.let { text -> { Text(text) } },
      trailingIcon =
        if (loading) {
          {
            CircularProgressIndicator(
              modifier = Modifier.size(20.dp).testTag("${field.fieldTag()}_loading"),
              strokeWidth = 2.dp,
            )
          }
        } else null,
      interactionSource = interactionSource,
      keyboardOptions = KeyboardOptions(imeAction = imeAction),
      keyboardActions =
        KeyboardActions(
          onNext = { onImeAction() },
          onGo = { onImeAction() },
          onSearch = { onImeAction() },
          onDone = { onImeAction() },
        ),
    )

    if (expanded && suggestions.isNotEmpty()) {
      Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 3.dp,
      ) {
        LazyColumn(
          modifier =
            Modifier.fillMaxWidth()
              .heightIn(max = 240.dp)
              .testTag(field.suggestionsTag())
              .semantics { contentDescription = suggestionsLabel },
        ) {
          // EFA kann dieselbe ID fuer mehrere benannte Halte liefern ("Messe",
          // "Bahnhof Bozen Sued - Messe"). Die ID allein ist deshalb kein
          // eindeutiger Listenschluessel; der Index macht auch exakte Dubletten
          // crashfrei. Die Zeilen sind zustandslos, ein Index ist hier stabil
          // genug.
          itemsIndexed(
            suggestions,
            key = { index, stop -> "${stop.id}:${stop.displayName}:$index" },
          ) { _, stop ->
            SuggestionRow(stop = stop, onClick = { onStopSelected(stop) })
          }
        }
      }
    }
  }
}

@Composable
private fun SuggestionRow(stop: Stop, onClick: () -> Unit) {
  Row(
    modifier =
      Modifier.fillMaxWidth()
        .clickable(onClick = onClick, role = Role.Button)
        .heightIn(min = 48.dp)
        .padding(horizontal = 16.dp, vertical = 12.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(8.dp),
  ) {
    Text(
      text = stop.displayName,
      style = MaterialTheme.typography.bodyLarge,
      maxLines = 2,
      overflow = TextOverflow.Ellipsis,
    )
  }
}
