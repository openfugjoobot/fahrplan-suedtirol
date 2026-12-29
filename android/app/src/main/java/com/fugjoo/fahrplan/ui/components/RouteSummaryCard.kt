package com.fugjoo.fahrplan.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme

/**
 * Die kompakte Suche nach einem Ergebnis: Start, Ziel und der Weg zurueck in
 * die Maske.
 *
 * Die ganze Karte ist **eine** Schaltflaeche. `Surface(onClick)` fasst Start,
 * Ziel und Chevron zu einem Knoten zusammen, damit TalkBack nicht drei Ziele
 * anbietet und ein Tipp irgendwo auf der Karte die Maske oeffnet. Das Chevron
 * ist dekorativ; den Zielort nennt der Text.
 */
@Composable
fun RouteSummaryCard(
  from: Stop,
  to: Stop,
  onOpenSearch: () -> Unit,
  modifier: Modifier = Modifier,
) {
  Surface(
    onClick = onOpenSearch,
    modifier = modifier.fillMaxWidth().testTag("route_summary"),
    shape = MaterialTheme.shapes.large,
    color = MaterialTheme.colorScheme.surface,
    tonalElevation = 1.dp,
  ) {
    Row(
      modifier = Modifier.heightIn(min = 72.dp).padding(horizontal = 16.dp, vertical = 12.dp),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Column(
        modifier = Modifier.weight(1f),
        verticalArrangement = Arrangement.spacedBy(2.dp),
      ) {
        Text(
          text = from.displayName,
          style = MaterialTheme.typography.titleMedium,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
        )
        Text(
          text = to.displayName,
          style = MaterialTheme.typography.bodyMedium,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
        )
      }
      Icon(
        painter = painterResource(R.drawable.ic_chevron_right),
        contentDescription = null,
        modifier = Modifier.size(24.dp),
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
}

@Preview(showBackground = true, widthDp = 411)
@Composable
private fun RouteSummaryCardPreview() {
  FahrplanTheme {
    RouteSummaryCard(
      from = Stop(id = "1", name = "Bozen, Busbahnhof", fullName = "Bozen, Busbahnhof"),
      to = Stop(id = "2", name = "Meran, Therme", fullName = "Meran, Therme"),
      onOpenSearch = {},
    )
  }
}
