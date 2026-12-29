package com.fugjoo.fahrplan.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme

/**
 * Die Kopfzeile des Prototyps: Marke und lokalisierter Name, sonst nichts.
 *
 * Meldungen und Einstellungen sind im Produkt geplant, aber noch nicht
 * implementiert; ein Knopf ohne Wirkung waere ein Versprechen ohne Deckung.
 * Deshalb traegt diese Leiste in diesem Paket genau eine Aktion: keine.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FahrplanTopBar(modifier: Modifier = Modifier) {
  TopAppBar(
    modifier = modifier,
    title = {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        // Dekorativ: den Namen traegt der Text daneben, nicht das Bild.
        Image(
          painter = painterResource(R.drawable.brand_logo),
          contentDescription = null,
          modifier = Modifier.size(32.dp),
        )
        Text(
          text = stringResource(R.string.app_title),
          style = MaterialTheme.typography.titleLarge,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
          modifier = Modifier.semantics { heading() },
        )
      }
    },
    colors =
      TopAppBarDefaults.topAppBarColors(
        containerColor = MaterialTheme.colorScheme.surface,
        titleContentColor = MaterialTheme.colorScheme.onSurface,
      ),
  )
}

@Preview(showBackground = true, widthDp = 411)
@Composable
private fun FahrplanTopBarPreview() {
  FahrplanTheme { FahrplanTopBar() }
}
