package com.fugjoo.fahrplan.feature.results

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.BottomSheetScaffold
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SheetState
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberBottomSheetScaffoldState
import androidx.compose.material3.rememberStandardBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.feature.detail.ConnectionDetail
import com.fugjoo.fahrplan.feature.timetable.SheetSnap
import com.fugjoo.fahrplan.feature.timetable.TimetableUiState

/** Peek zeigt gut ein Drittel der Flaeche; Full den Rest unter der Kopfzeile. */
private const val PeekFraction = 0.35f

/**
 * Das persistente Ergebnisblatt.
 *
 * Es gibt keinen versteckten Zustand und keinen Scrim: das Blatt ist immer da,
 * Peek zeigt die oberen 35 % der Flaeche, Full reicht bis unter Kopfzeile und
 * Routenkarte (der Gastgeber legt es unter beide). Bewegung und Einrasten
 * kommen von Material, nicht von einer zweiten Physik wie im Web.
 *
 * [state.sheetSnap] ist die einzige Wahrheit der Stufe: eine Geste meldet sich
 * ueber [onSnap], ein Wechsel von aussen (zurueck aus dem Detail) zieht das
 * Blatt nach.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TimetableSheet(
  state: TimetableUiState,
  onSelect: (Int) -> Unit,
  onSnap: (SheetSnap) -> Unit,
  modifier: Modifier = Modifier,
  sheetState: SheetState = rememberTimetableSheetState(state.sheetSnap, onSnap),
  detail: Connection? = null,
  onCloseDetail: () -> Unit = {},
) {
  BoxWithConstraints(modifier = modifier.testTag("timetable_region")) {
    val peekHeight = maxHeight * PeekFraction
    val scaffoldState = rememberBottomSheetScaffoldState(bottomSheetState = sheetState)

    LaunchedEffect(state.sheetSnap) {
      val target = state.sheetSnap.toSheetValue()
      if (sheetState.targetValue != target) {
        when (target) {
          SheetValue.Expanded -> sheetState.expand()
          SheetValue.PartiallyExpanded -> sheetState.partialExpand()
          else -> Unit
        }
      }
    }

    BottomSheetScaffold(
      scaffoldState = scaffoldState,
      sheetPeekHeight = peekHeight,
      sheetDragHandle = { BottomSheetDefaults.DragHandle() },
      sheetContent = {
        if (detail != null) {
          // Kompakt: das Detail ersetzt die Liste im selben Blatt. Der
          // Zurueck-Pfeil im Detail ist der einzige Weg zurueck auf die Liste;
          // der System-Zurueck nimmt dieselbe Route.
          ConnectionDetail(
            connection = detail,
            onBack = onCloseDetail,
            modifier = Modifier.navigationBarsPadding(),
          )
        } else {
          TimetableSheetContent(state = state, onSelect = onSelect)
        }
      },
      containerColor = MaterialTheme.colorScheme.background,
      sheetContainerColor = MaterialTheme.colorScheme.surface,
    ) { padding ->
      MapPlaceholder(modifier = Modifier.fillMaxSize().padding(padding))
    }
  }
}

/**
 * Die Stufe des Blatts als Material-Zustand.
 *
 * `skipHiddenState = true` ist die Zusage „kein verstecktes Blatt“: Material
 * lehnt ein Ziel `Hidden` ab, statt es still auszufuehren. Jede angenommene
 * Stufe geht als [SheetSnap] nach aussen.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun rememberTimetableSheetState(
  initial: SheetSnap = SheetSnap.PEEK,
  onSnap: (SheetSnap) -> Unit = {},
): SheetState {
  val state =
    rememberStandardBottomSheetState(
      initialValue = initial.toSheetValue(),
      skipHiddenState = true,
      // `skipHiddenState` verbietet das Verstecken; die Rueckmeldung selbst
      // darf hier **nicht** nach aussen gehen. Material fragt
      // `confirmValueChange` auch beim Aufbau der Semantik ab („darf ich?“,
      // nicht „ich habe gewechselt“). Wer dort den Zustand zurueckschreibt,
      // baut eine Schleife: Semantik -> Abfrage -> Zustand -> Semantik.
      confirmValueChange = { value -> value != SheetValue.Hidden },
    )

  // Gemeldet wird erst der **angenommene** Wert, einmal je Wechsel.
  val latestOnSnap by rememberUpdatedState(onSnap)
  LaunchedEffect(state) {
    snapshotFlow { state.currentValue }.collect { value ->
      when (value) {
        SheetValue.Expanded -> latestOnSnap(SheetSnap.FULL)
        SheetValue.PartiallyExpanded -> latestOnSnap(SheetSnap.PEEK)
        SheetValue.Hidden -> Unit
      }
    }
  }
  return state
}

@OptIn(ExperimentalMaterial3Api::class)
private fun SheetSnap.toSheetValue(): SheetValue =
  when (this) {
    SheetSnap.PEEK -> SheetValue.PartiallyExpanded
    SheetSnap.FULL -> SheetValue.Expanded
  }

@Composable
private fun TimetableSheetContent(state: TimetableUiState, onSelect: (Int) -> Unit) {
  Column(
    modifier =
      Modifier.fillMaxWidth().fillMaxHeight().navigationBarsPadding().testTag("timetable_sheet")
  ) {
    Text(
      text = stringResource(R.string.results_connections),
      style = MaterialTheme.typography.titleSmall,
      modifier =
        Modifier.padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 8.dp)
          .semantics { heading() },
    )
    ConnectionList(
      result = state.result,
      selectedIndex = state.selectedConnection,
      loading = state.connectionLoading,
      error = state.error,
      onSelect = onSelect,
      requestedDate = state.form.date,
      modifier = Modifier.weight(1f),
    )
  }
}

/**
 * Die Kartenflaeche des Prototyps: eine neutrale Flaeche mit einem Hinweis,
 * kein nachgebauter Live-Bestand. Die Karte kommt in einem eigenen Paket; bis
 * dahin waeren erfundene Fahrzeuge oder Halte ein Versprechen ohne Deckung.
 */
@Composable
private fun MapPlaceholder(modifier: Modifier = Modifier) {
  Box(
    modifier =
      modifier.testTag("map_placeholder").background(MaterialTheme.colorScheme.surfaceVariant),
    contentAlignment = Alignment.Center,
  ) {
    Column(
      modifier = Modifier.padding(24.dp),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
      Text(
        text = stringResource(R.string.map_placeholder),
        style = MaterialTheme.typography.titleMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      Text(
        text = stringResource(R.string.map_placeholder_note),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.Center,
      )
    }
  }
}
