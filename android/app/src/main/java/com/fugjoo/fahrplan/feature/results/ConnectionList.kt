package com.fugjoo.fahrplan.feature.results

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.ConnectionsResult
import com.fugjoo.fahrplan.feature.timetable.TimetableError
import com.fugjoo.fahrplan.ui.components.text
import java.time.LocalDate

/**
 * Die Ergebnisflaeche des Blatts: die Liste und ihre vier Zustaende.
 *
 * Bewusst ohne Frueher/Spaeter: das Blaettern beginnt in einem eigenen Paket,
 * und ein Knopf ohne Wirkung waere ein Versprechen ohne Deckung. Genauso fehlt
 * ein Aktualisieren-Knopf — die Suche selbst ist der Weg zu neuen Zahlen.
 *
 * [result] ist `null`, solange noch keine Suche gelaufen ist. Das ist kein
 * Leerzustand: vor der ersten Suche steht eine Aufforderung, nicht „keine
 * Verbindung gefunden“.
 */
@Composable
fun ConnectionList(
  result: ConnectionsResult?,
  selectedIndex: Int?,
  loading: Boolean,
  error: TimetableError?,
  onSelect: (Int) -> Unit,
  modifier: Modifier = Modifier,
  requestedDate: LocalDate? = null,
) {
  val connections = result?.connections.orEmpty()

  // Zustaende (leer, laedt, Fehler, Aufforderung) stehen **oben** unter der
  // Ueberschrift, nicht mittig in der ganzen Blattflaeche: Peek zeigt nur den
  // oberen Streifen, eine zentrierte Meldung laege darunter ausserhalb des
  // Bildes. Die Liste selbst scrollt unabhaengig davon.
  Box(modifier = modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
    when {
      error != null ->
        ResultMessage(
          tag = "results_error",
          title = error.text(),
          body = null,
          liveRegion = LiveRegionMode.Assertive,
        )

      loading && connections.isEmpty() ->
        Column(
          horizontalAlignment = Alignment.CenterHorizontally,
          verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          CircularProgressIndicator()
          ResultMessage(
            tag = "results_loading",
            title = stringResource(R.string.results_searching),
            body = null,
            liveRegion = LiveRegionMode.Polite,
          )
        }

      result == null ->
        ResultMessage(
          tag = "results_prompt",
          title = stringResource(R.string.results_prompt),
          body = null,
        )

      connections.isEmpty() ->
        ResultMessage(
          tag = "results_empty",
          title = stringResource(R.string.results_empty),
          body = stringResource(R.string.results_empty_hint),
          liveRegion = LiveRegionMode.Polite,
        )

      else ->
        LazyColumn(
          modifier = Modifier.fillMaxSize().testTag("connection_list"),
          contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
          verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
          itemsIndexed(
            items = connections,
            key = { index, connection -> "$index|${connection.depart}|${connection.arrive}" },
          ) { index, connection ->
            ConnectionRow(
              connection = connection,
              selected = selectedIndex == index,
              onClick = { onSelect(index) },
              requestedDate = requestedDate,
            )
          }
        }
    }
  }
}

/**
 * Eine Meldung der Ergebnisflaeche. [liveRegion] macht sie fuer TalkBack
 * anhoerbar, ohne dass der Fokus dorthin wandern muss: Laden und Leer hoeflich,
 * ein Fehler bestimmt (er unterbricht die laufende Ansage).
 */
@Composable
private fun ResultMessage(
  tag: String,
  title: String,
  body: String?,
  liveRegion: LiveRegionMode? = null,
) {
  val announcement =
    if (liveRegion == null) Modifier
    else Modifier.semantics { this.liveRegion = liveRegion }
  Column(
    modifier = Modifier.padding(24.dp).then(announcement).testTag(tag),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(6.dp),
  ) {
    Text(
      text = title,
      style = MaterialTheme.typography.titleSmall,
      color = MaterialTheme.colorScheme.onSurface,
      textAlign = TextAlign.Center,
    )
    if (body != null) {
      Text(
        text = body,
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.Center,
      )
    }
  }
}
