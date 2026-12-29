package com.fugjoo.fahrplan.feature.timetable

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.domain.model.StopPoint
import com.fugjoo.fahrplan.feature.results.TimetableSheet
import com.fugjoo.fahrplan.ui.components.FahrplanTopBar
import com.fugjoo.fahrplan.ui.components.RouteSummaryCard
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import java.time.LocalDate
import java.time.LocalTime

/**
 * Der Gastgeber der Auskunft: Kopfzeile, kompakte Suche und darunter das
 * persistente Ergebnisblatt.
 *
 * Die Reihenfolge ist die Zusage des Blatts: weil es **unter** Kopfzeile und
 * Routenkarte liegt, endet die volle Stufe dort und verdeckt weder Marke noch
 * Suchweg. Die Navigation (Suche, Detail, Zurueck) kommt von aussen; dieser
 * Bildschirm ist zustandslos und nimmt den Zustand als Parameter.
 *
 * [detail] ist die geoeffnete Verbindung auf kompakter Breite. Sie ersetzt im
 * Blatt die Liste, waehrend die Karte oben stehen bleibt; auf erweiterter
 * Breite zeigt die Navigation Liste und Detail nebeneinander und laesst
 * [detail] leer. Ohne Start und Ziel traegt die Karte statt der Routenzeile
 * einen echten Weg in die Suche — sonst waere „Zurueck aus der Suche“ eine
 * Sackgasse.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TimetableScreen(
  state: TimetableUiState,
  onOpenSearch: () -> Unit,
  onSelect: (Int) -> Unit,
  onSnap: (SheetSnap) -> Unit,
  modifier: Modifier = Modifier,
  detail: Connection? = null,
  onCloseDetail: () -> Unit = {},
) {
  Column(modifier = modifier.fillMaxSize().testTag("timetable_screen")) {
    FahrplanTopBar()
    val from = state.form.from
    val to = state.form.to
    if (from != null && to != null) {
      RouteSummaryCard(
        from = from,
        to = to,
        onOpenSearch = onOpenSearch,
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
      )
    } else {
      SearchPromptCard(onOpenSearch = onOpenSearch)
    }
    TimetableSheet(
      state = state,
      onSelect = onSelect,
      onSnap = onSnap,
      detail = detail,
      onCloseDetail = onCloseDetail,
      modifier = Modifier.weight(1f),
    )
  }
}

/**
 * Der Weg in die Suche, solange keine Strecke gewaehlt ist. Dieselbe Karte wie
 * die Routenzeile, nur mit dem Titel der Suche: ein Klickziel, kein Knopf.
 */
@Composable
private fun SearchPromptCard(onOpenSearch: () -> Unit) {
  Surface(
    onClick = onOpenSearch,
    modifier =
      Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp).testTag("open_search"),
    shape = MaterialTheme.shapes.large,
    color = MaterialTheme.colorScheme.surface,
    tonalElevation = 1.dp,
  ) {
    Row(
      modifier = Modifier.heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 12.dp),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(
        text = stringResource(R.string.search_title),
        style = MaterialTheme.typography.titleMedium,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier.weight(1f),
      )
      Icon(
        painter = painterResource(R.drawable.ic_chevron_right),
        contentDescription = null,
        modifier = Modifier.size(24.dp),
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
}

@Preview(showBackground = true, widthDp = 411, heightDp = 891)
@Composable
private fun TimetableScreenPreview() {
  FahrplanTheme(darkTheme = false) {
    TimetableScreen(
      state =
        TimetableUiState(
          form =
            SearchFormState(
              from = Stop(id = "1", name = "Bozen", fullName = "Bozen, Bahnhof Bozen"),
              to = Stop(id = "2", name = "Meran", fullName = "Meran, Bahnhof Meran"),
              date = LocalDate.of(2026, 12, 29),
              time = LocalTime.of(11, 30),
            ),
          result =
            ConnectionsResult(
              origin = "Bozen, Bahnhof Bozen",
              destination = "Meran, Bahnhof Meran",
              connections =
                listOf(
                  Connection(
                    depart = "11:36",
                    arrive = "12:15",
                    duration = "00:39",
                    interchange = 0,
                    legs =
                      listOf(
                        Leg(
                          line = "16135",
                          product = "Regionalzug",
                          symbol = "REG",
                          destination = "Meran",
                          durationMin = 39,
                          departure =
                            StopPoint(
                              name = "Bozen, Bahnhof Bozen",
                              planned = "11:35",
                              realtime = "11:36",
                              date = "2026-12-29",
                              punctuality = Punctuality.Known(1),
                            ),
                          arrival =
                            StopPoint(
                              name = "Meran, Bahnhof Meran",
                              planned = "12:15",
                              realtime = "12:15",
                              date = "2026-12-29",
                              punctuality = Punctuality.Known(0),
                            ),
                          modeType = "6",
                        )
                      ),
                  )
                ),
            ),
        ),
      onOpenSearch = {},
      onSelect = {},
      onSnap = {},
    )
  }
}
