package com.fugjoo.fahrplan.ui.navigation

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.scene.Scene
import androidx.navigation3.scene.SceneStrategy
import androidx.navigation3.scene.SceneStrategyScope

/**
 * Die Szenen des Prototyps: Vollbild, Detail im Blatt (kompakt) oder Detail
 * neben der Liste (erweitert).
 *
 * Navigation 3 rechnet Szenen aus dem Back-Stack; diese Strategie liefert
 * **jede** Szene selbst (kein Rueckfall auf `SinglePaneSceneStrategy`), weil
 * die Gleichheit der Szene hier bewusst am Inhalt haengt:
 *
 * - **Vollbild:** der oberste Eintrag, etwa die Suche.
 * - **Kompakt:** Das Detail ist eine eigene Route, aber es **ersetzt nur die
 *   Liste** im bestehenden Blatt. Die Szene rendert deshalb den Auskunfts-
 *   Gastgeber ([TimetableRoute]) und nicht das Detail-Vollbild; die Karte
 *   bleibt oben sichtbar. `previousEntries` laesst Navigation 3 genau eine
 *   Ebene poppen.
 * - **Erweitert:** Liste und Detail stehen nebeneinander. Die Detail-Flaeche
 *   bekommt keinen eigenen Zurueck-Pfeil; der System-Zurueck schliesst rechts.
 *
 * Wichtig ist `equals`: die dekorierten `NavEntry`-Instanzen entstehen bei
 * jeder Komposition neu, ihre `contentKey`s sind stabil. Verglich die Szene
 * die Instanzen (wie die Standard-Szene), saehe Navigation 3 bei jeder
 * Komposition eine „neue“ Szene, startete eine Transition und komponierte das
 * Blatt doppelt — zwei `SheetState`s schrieben sich dann gegenseitig die
 * Stufe. Der Vergleich ueber `contentKey` macht die Szene wertgleich.
 */
class PersistentSheetSceneStrategy<T : Any>(private val expanded: Boolean) : SceneStrategy<T> {

  override fun SceneStrategyScope<T>.calculateScene(entries: List<NavEntry<T>>): Scene<T> {
    val top = entries.last()
    val detailEntry =
      top.takeIf { it.metadata.containsKey(FahrplanSceneMetadata.ConnectionDetail) }
    val hostEntry =
      entries.lastOrNull { it.metadata.containsKey(FahrplanSceneMetadata.TimetableHost) }

    return when {
      detailEntry != null && hostEntry != null && expanded ->
        DetailPanesScene(
          key = "timetable-detail-panes",
          previousEntries = entries.dropLast(1),
          listEntry = hostEntry,
          detailEntry = detailEntry,
        )
      detailEntry != null && hostEntry != null ->
        SheetDetailScene(
          key = "timetable-sheet-detail",
          previousEntries = entries.dropLast(1),
          hostEntry = hostEntry,
        )
      else -> FullScreenScene(key = top.contentKey, previousEntries = entries.dropLast(1), entry = top)
    }
  }
}

/**
 * Die Marker, an denen die Szene ihre Eintraege erkennt. `NavEntry.key` ist in
 * Navigation 3 nicht oeffentlich; Metadaten sind der vorgesehene Weg und
 * ueberleben die Dekoratoren (Prozesszustand, Lifecycle).
 */
object FahrplanSceneMetadata {
  const val TimetableHost = "fahrplan:timetable_host"
  const val ConnectionDetail = "fahrplan:connection_detail"
}

/** Vollbild: der oberste Eintrag, etwa die geoeffnete Suche. */
private class FullScreenScene<T : Any>(
  override val key: Any,
  override val previousEntries: List<NavEntry<T>>,
  private val entry: NavEntry<T>,
) : Scene<T> {
  override val entries: List<NavEntry<T>> = listOf(entry)
  override val content: @Composable () -> Unit = { entry.Content() }

  override fun equals(other: Any?): Boolean =
    other is FullScreenScene<*> &&
      key == other.key &&
      entries.contentKeys() == other.entries.contentKeys() &&
      previousEntries.contentKeys() == other.previousEntries.contentKeys()

  override fun hashCode(): Int =
    listOf(key, entries.contentKeys(), previousEntries.contentKeys()).hashCode()

  override fun toString(): String = "FullScreenScene(key=$key)"
}

/**
 * Kompakt: eine Szene, ein Eintrag. Das Detail steckt im Gastgeber, weil es
 * dessen Blatt ersetzt — die Detail-Route ist der Ausloeser, nicht die Flaeche.
 */
private class SheetDetailScene<T : Any>(
  override val key: Any,
  override val previousEntries: List<NavEntry<T>>,
  private val hostEntry: NavEntry<T>,
) : Scene<T> {
  override val entries: List<NavEntry<T>> = listOf(hostEntry)
  override val content: @Composable () -> Unit = { hostEntry.Content() }

  override fun equals(other: Any?): Boolean =
    other is SheetDetailScene<*> &&
      key == other.key &&
      entries.contentKeys() == other.entries.contentKeys() &&
      previousEntries.contentKeys() == other.previousEntries.contentKeys()

  override fun hashCode(): Int =
    listOf(key, entries.contentKeys(), previousEntries.contentKeys()).hashCode()

  override fun toString(): String = "SheetDetailScene(key=$key)"
}

/** Erweitert: Liste links, Detail rechts; der System-Zurueck schliesst rechts. */
private class DetailPanesScene<T : Any>(
  override val key: Any,
  override val previousEntries: List<NavEntry<T>>,
  private val listEntry: NavEntry<T>,
  private val detailEntry: NavEntry<T>,
) : Scene<T> {
  override val entries: List<NavEntry<T>> = listOf(listEntry, detailEntry)
  override val content: @Composable () -> Unit = {
    Row(modifier = Modifier.fillMaxSize()) {
      Column(modifier = Modifier.weight(0.45f)) { listEntry.Content() }
      VerticalDivider()
      Column(modifier = Modifier.weight(0.55f)) { detailEntry.Content() }
    }
  }

  override fun equals(other: Any?): Boolean =
    other is DetailPanesScene<*> &&
      key == other.key &&
      entries.contentKeys() == other.entries.contentKeys() &&
      previousEntries.contentKeys() == other.previousEntries.contentKeys()

  override fun hashCode(): Int =
    listOf(key, entries.contentKeys(), previousEntries.contentKeys()).hashCode()

  override fun toString(): String = "DetailPanesScene(key=$key)"
}

private fun <T : Any> List<NavEntry<T>>.contentKeys(): List<Any> = map { it.contentKey }
