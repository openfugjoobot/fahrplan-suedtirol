package com.fugjoo.fahrplan.ui.navigation

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.exclude
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.ui.NavDisplay
import com.fugjoo.fahrplan.feature.detail.ConnectionDetail
import com.fugjoo.fahrplan.feature.search.SearchScreen
import com.fugjoo.fahrplan.feature.timetable.SheetSnap
import com.fugjoo.fahrplan.feature.timetable.TimetableScreen
import com.fugjoo.fahrplan.feature.timetable.TimetableViewModel

/** Ab hier stehen Liste und Detail nebeneinander (Material „medium“). */
private const val EXPANDED_MIN_WIDTH_DP = 600

/**
 * Die Navigation des Prototyps. Navigation 3 ist der **einzige** Back-Stack;
 * es gibt keine zweite Dispatcher-Kette daneben.
 *
 * Der Kaltstart ohne gespeicherten Zustand legt zwei Routen: die Auskunft
 * unten, die Suche oben. Eine erfolgreiche Suche nimmt die Suche vom Stapel
 * (Ergebnis auf Peek). Ein Tipp auf eine Verbindung legt die Detail-Route
 * obendrauf; Zurueck raeumt genau diese Route weg. Auf kompakter Breite liegt
 * das Detail im persistenten Blatt und ersetzt die Liste, auf erweiterter
 * Breite stehen beide nebeneinander ([PersistentSheetSceneStrategy]).
 *
 * Zwei Ereignisse brauchen mehr als einen Stapel-Pop:
 *
 * - **Neue Antwort:** eine neue Suche meint neue Verbindungen. Der Zaehler
 *   `searchGeneration` (nicht die Antwort selbst) schliesst Such- und
 *   Detail-Routen, auch wenn der Index zufaellig weiter gueltig waere.
 * - **Volles Blatt:** solange das Blatt Full ist und kein Detail offen ist,
 *   legt der System-Zurueck es auf Peek, statt die App zu verlassen. Das ist
 *   ein Blatt-Zustand, keine Route — deshalb ein `BackHandler` unter dem
 *   Navigation-3-Handler, keine parallele Navigation.
 */
@Composable
fun FahrplanNav(viewModel: TimetableViewModel, modifier: Modifier = Modifier) {
  val backStack = rememberNavBackStack(TimetableRoute, SearchRoute)
  FahrplanNav(viewModel = viewModel, backStack = backStack, modifier = modifier)
}

@Composable
internal fun FahrplanNav(
  viewModel: TimetableViewModel,
  backStack: NavBackStack<NavKey>,
  modifier: Modifier = Modifier,
  insets: WindowInsets? = null,
) {
  val state by viewModel.uiState.collectAsStateWithLifecycle()
  val safeDrawing = WindowInsets.safeDrawing
  val keyboard = WindowInsets.ime
  val withoutKeyboard = remember(safeDrawing, keyboard) { safeDrawing.exclude(keyboard) }
  val windowInsets = insets ?: withoutKeyboard
  val expanded = isExpandedWidth()

  fun openSearch() {
    if (backStack.lastOrNull() != SearchRoute) backStack.add(SearchRoute)
  }

  fun openDetail(index: Int, expandedWidth: Boolean) {
    val connections = viewModel.uiState.value.result?.connections ?: return
    if (index !in connections.indices) return
    viewModel.selectConnection(index)
    // Auf kompakter Breite ist das Detail nur im vollen Blatt sichtbar; auf
    // erweiterter Breite steht es daneben, das Blatt bleibt Peek.
    if (!expandedWidth) viewModel.setSheetSnap(SheetSnap.FULL)
    // Ein Detail zur Zeit: eine vorhandene Detail-Route wird ersetzt.
    backStack.removeAll { it is ConnectionDetailRoute }
    backStack.add(ConnectionDetailRoute(index))
  }

  fun closeDetail() {
    viewModel.closeDetail()
    viewModel.setSheetSnap(SheetSnap.PEEK)
    if (backStack.lastOrNull() is ConnectionDetailRoute) {
      backStack.removeAt(backStack.lastIndex)
    }
  }

  /** Der eine Pop-Pfad fuer System-Zurueck und die Pfeile der Bildschirme. */
  fun pop() {
    val top = backStack.lastOrNull() ?: return
    if (top !is ConnectionDetailRoute && top !is SearchRoute) return
    backStack.removeAt(backStack.lastIndex)
    if (top is ConnectionDetailRoute) {
      viewModel.closeDetail()
      viewModel.setSheetSnap(SheetSnap.PEEK)
    }
    // SearchRoute: das Formular bleibt im ViewModel stehen, nichts wird geleert.
  }

  // Neue Antwort: Such- und Detail-Routen gehoeren zur alten Antwort.
  var seenGeneration by rememberSaveable { mutableIntStateOf(state.searchGeneration) }
  LaunchedEffect(state.searchGeneration) {
    val generation = state.searchGeneration
    if (generation > seenGeneration) {
      backStack.removeAll { it is ConnectionDetailRoute }
      viewModel.closeDetail()
      if (backStack.lastOrNull() == SearchRoute) backStack.removeAt(backStack.lastIndex)
    }
    seenGeneration = generation
  }

  // Ein Detail-Index ohne passende Antwort zeigt ins Leere und wird
  // verworfen, statt eine fremde Verbindung zu zeigen. Waehrend eines
  // Nachladens nach Prozessneustart fehlt die Antwort noch — dann bleibt die
  // wiederhergestellte Route stehen, bis die Antwort da ist oder das Nachladen
  // scheitert.
  LaunchedEffect(backStack.toList(), state.result, state.reloadPending) {
    if (state.reloadPending) return@LaunchedEffect
    val top = backStack.lastOrNull()
    if (top is ConnectionDetailRoute && state.result?.connections?.getOrNull(top.index) == null) {
      viewModel.closeDetail()
      viewModel.setSheetSnap(SheetSnap.PEEK)
      backStack.removeAt(backStack.lastIndex)
    }
  }

  NavDisplay(
    backStack = backStack,
    onBack = { pop() },
    modifier = modifier,
    sceneStrategy = PersistentSheetSceneStrategy(expanded = expanded),
    entryProvider =
      entryProvider {
        entry<TimetableRoute>(metadata = mapOf(FahrplanSceneMetadata.TimetableHost to true)) {
          val ui by viewModel.uiState.collectAsStateWithLifecycle()
          // Die Breite hier neu lesen: der Eintrag kann laenger leben als die
          // Komposition, die ihn gebaut hat (Groessenwechsel, Faltung).
          val expandedWidth = isExpandedWidth()
          val detailIndex = (backStack.lastOrNull() as? ConnectionDetailRoute)?.index
          // Wird das Fenster bei offenem Detail schmal (Rotation, Faltung),
          // gehoert das Detail ins volle Blatt. `openDetail` setzt FULL nur
          // beim Oeffnen auf kompakter Breite; ein Groessenwechsel kommt hier
          // an. Ohne offenes Detail bleibt die Stufe unangetastet.
          LaunchedEffect(expandedWidth, detailIndex) {
            if (!expandedWidth && detailIndex != null) {
              viewModel.setSheetSnap(SheetSnap.FULL)
            }
          }
          val detail =
            if (expandedWidth) null else detailIndex?.let { ui.result?.connections?.getOrNull(it) }

          BackHandler(
            enabled = detailIndex == null && ui.sheetSnap == SheetSnap.FULL,
          ) {
            viewModel.setSheetSnap(SheetSnap.PEEK)
          }

          TimetableScreen(
            state = ui,
            detail = detail,
            onOpenSearch = { openSearch() },
            onSelect = { index -> openDetail(index, expandedWidth) },
            onSnap = viewModel::setSheetSnap,
            onCloseDetail = { closeDetail() },
            modifier =
              Modifier.windowInsetsPadding(windowInsets.only(WindowInsetsSides.Horizontal)),
          )
        }

        entry<SearchRoute> {
          val ui by viewModel.uiState.collectAsStateWithLifecycle()
          SearchScreen(
            state = ui,
            onQueryChange = viewModel::updateQuery,
            onFieldFocused = viewModel::focusField,
            onFieldBlurred = viewModel::blurField,
            onStopSelected = viewModel::selectStop,
            onDateTimeChange = { date, time, arrival ->
              viewModel.updateDateTime(date, time, arrival)
            },
            onSubmit = viewModel::search,
            onBack = { pop() },
            modifier = Modifier.windowInsetsPadding(windowInsets),
          )
        }

        entry<ConnectionDetailRoute>(metadata = mapOf(FahrplanSceneMetadata.ConnectionDetail to true)) { route ->
          val ui by viewModel.uiState.collectAsStateWithLifecycle()
          val expandedWidth = isExpandedWidth()
          val connection = ui.result?.connections?.getOrNull(route.index)
          if (connection != null) {
            ConnectionDetail(
              connection = connection,
              // Im List-Detail-Pane gibt es keinen zweiten Zurueck-Pfeil.
              onBack = null,
              modifier =
                if (expandedWidth) Modifier.windowInsetsPadding(windowInsets) else Modifier,
            )
          }
        }
      },
  )
}

/**
 * Erweiterte Breite? Gelesen aus der **Fensterflaeche**, nicht aus dem Geraet:
 * ein Foldable oder ein freies Fenster wechselt die Szene mit seiner Groesse.
 * Als eigene Composable, damit jeder Eintrag den aktuellen Wert liest und
 * nicht den beim Bau des Back-Stacks.
 */
@Composable
private fun isExpandedWidth(): Boolean {
  val density = LocalDensity.current
  val width = LocalWindowInfo.current.containerSize.width
  return with(density) { width.toDp() } >= EXPANDED_MIN_WIDTH_DP.dp
}
