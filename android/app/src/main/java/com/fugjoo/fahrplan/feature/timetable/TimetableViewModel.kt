package com.fugjoo.fahrplan.feature.timetable

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.fugjoo.fahrplan.domain.TimetableException
import com.fugjoo.fahrplan.domain.TimetableRepository
import com.fugjoo.fahrplan.domain.model.AppLocale
import com.fugjoo.fahrplan.domain.model.AppLocaleProvider
import com.fugjoo.fahrplan.domain.model.SearchRequest
import com.fugjoo.fahrplan.domain.model.Stop
import com.fugjoo.fahrplan.domain.model.SystemAppLocaleProvider
import com.fugjoo.fahrplan.domain.time.FahrplanClock
import com.fugjoo.fahrplan.domain.time.SystemFahrplanClock
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.LocalDate
import java.time.LocalTime
import java.time.temporal.ChronoUnit
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * Der Suchzustand des Prototyps.
 *
 * Er kennt nur das Repository, die Uhr und den Sprach-Provider — keine Compose-
 * oder Navigationsabhaengigkeit. Die Hilt-Annotation ist reine Verdrahtung: der
 * Konstruktor bleibt oeffentlich, damit Tests ihn direkt mit einer festen Uhr
 * und einer festen Sprache bauen koennen. Damit sind Debounce, Abbruch und
 * Veraltung ohne Geraet pruefbar, und die UI bleibt eine reine Darstellung von
 * [TimetableUiState].
 *
 * Die vier Regeln, die hier gelten und nicht in der UI liegen duerfen:
 *
 * - Haltestellen werden erst ab [MIN_QUERY_LENGTH] getrimmten Zeichen gesucht,
 *   danach [DEBOUNCE_MS] Millisekunden nach dem letzten Tastendruck. Der
 *   Netzpfad antwortet darunter mit HTTP 400 `bad_request`.
 * - Nur die aktuelle Anfrage darf Vorschlaege schreiben. Eine aeltere Antwort
 *   wird abgebrochen und zusaetzlich an einem Zaehler gemessen: selbst wenn sie
 *   noch eintrifft, aendert sie nichts mehr.
 * - Alte Treffer bleiben nur stehen, solange dieselbe normalisierte Anfrage
 *   erneut laeuft; jede andere Eingabe raeumt sie sofort weg.
 * - Eine Suche braucht Start und Ziel. Sie laeuft einmal je Anfrage, Ergebnisse
 *   veralteter Suchen werden verworfen, und Erfolg heisst: Ergebnis plus Peek.
 *
 * Eingaben (Formular, Entwurf, Auswahl, Blattstufe) liegen zusaetzlich im
 * [TimetableStateStore]; die Netz-Antwort nicht. Wurde vor einem
 * Prozessneustart eine Suche abgeschickt, laeuft sie dort **genau einmal** neu
 * (mit der aktuellen Sprache), und eine offene Detail-Auswahl bleibt bis zur
 * Antwort stehen; erst die neue Antwort entscheidet ueber ihren Index.
 */
// Der parameterlose SavedStateHandle ist der Testpfad (Tests bauen das
// ViewModel direkt); im Graphen liefert Hilt den echten Handle.
@Suppress("VisibleForTests")
@HiltViewModel
class TimetableViewModel
@Inject
constructor(
  private val repository: TimetableRepository,
  private val clock: FahrplanClock = SystemFahrplanClock,
  private val localeProvider: AppLocaleProvider = SystemAppLocaleProvider,
  private val savedStateHandle: SavedStateHandle = SavedStateHandle(),
) : ViewModel() {

  /**
   * Test-Konstruktor: eine feste Sprache statt eines Providers. Der
   * Produktionspfad liest die Sprache ueber [AppLocaleProvider] bei jeder
   * Anfrage neu.
   */
  constructor(
    repository: TimetableRepository,
    clock: FahrplanClock,
    locale: AppLocale,
    savedStateHandle: SavedStateHandle = SavedStateHandle(),
  ) : this(repository, clock, AppLocaleProvider { locale }, savedStateHandle)

  private val store = TimetableStateStore(savedStateHandle)

  private val initialForm: SearchFormState =
    clock.now().withZoneSameInstant(FahrplanClock.ZONE).let { now ->
      SearchFormState(
        date = now.toLocalDate(),
        // Die Maske fuehrt Minuten, keine Sekunden.
        time = now.toLocalTime().truncatedTo(ChronoUnit.MINUTES),
      )
    }

  private val restored = store.restore(TimetableUiState(form = initialForm))

  private val _uiState = MutableStateFlow(restored.state)

  val uiState: StateFlow<TimetableUiState> = _uiState.asStateFlow()

  /** Die laufende Vorschlagsanfrage; wird bei jeder Eingabe ersetzt. */
  private var suggestionJob: Job? = null

  /** Zaehler gegen veraltete Antworten, die den Abbruch ueberleben. */
  private var suggestionToken = 0

  /** Feld und normalisierte Anfrage, zu der die Vorschlaege gehoeren. */
  private var suggestionField: StopField? = null
  private var suggestionQuery: String? = null

  /** Die laufende Suche und ihre Kennung. */
  private var searchJob: Job? = null
  private var searchToken = 0
  private var runningSearchKey: String? = null

  /*
    Der `init`-Block steht bewusst NACH allen veraenderlichen Feldern oben.
    Kotlin fuehrt Feld-Initialisierer und `init`-Bloecke in Textreihenfolge aus;
    ein `init` davor wuerde die von `updateQuery` gesetzten Token und Felder
    gleich wieder auf null setzen, und die wiederhergestellte Vorschlagssuche
    waere beim Eintreffen verworfen.
  */
  init {
    val state = _uiState.value
    val field = state.activeField
    val draft = state.draftQuery

    // Prozessneustart: die letzte Suche genau einmal nachladen, mit der
    // aktuellen Sprache. Die Auswahl bleibt bis zur Antwort stehen, damit die
    // wiederhergestellte Detail-Route nicht ins Leere zeigt.
    if (restored.reloadSearch) {
      reloadRestoredSearch(selection = state.selectedConnection)
    }

    // Ein wiederhergestellter Entwurf beweist, dass das Feld offen war. Die
    // Vorschlaege dazu sind fluechtig: sie werden genau einmal neu geholt,
    // statt einen leeren Treffer als „nichts gefunden“ auszugeben. Ein
    // Nachladen der Suche raeumt die Eingabe ohnehin weg.
    if (!restored.reloadSearch && field != null && draft.trim().length >= MIN_QUERY_LENGTH) {
      updateQuery(field, draft)
    }
  }

  /**
   * Ein Feld bekommt den Fokus. Das ist **kein** Tippen: die gewaehlte
   * Haltestelle bleibt sichtbar (der Entwurf startet mit ihrem Namen), und
   * erst [updateQuery] loescht die Auswahl — aber nur, wenn der Text wirklich
   * ein anderer wird. So zeigt das Feld nach dem Antippen denselben Wert, mit
   * dem eine Suche laufen wuerde; ein leeres Feld bei gefuellter Auswahl gibt
   * es nicht mehr.
   */
  fun focusField(field: StopField) {
    if (_uiState.value.activeField == field) return
    suggestionJob?.cancel()
    suggestionToken += 1
    suggestionField = null
    suggestionQuery = null
    updateState { state ->
      state.copy(
        activeField = field,
        draftQuery = selectedStop(state, field)?.displayName.orEmpty(),
        suggestions = emptyList(),
        stopLoading = false,
      )
    }
  }

  /**
   * Ein Feld verliert den Fokus, ohne dass getippt wurde: der Entwurf ist leer
   * oder traegt weiterhin den gespeicherten Namen, also schliesst das Feld und
   * die Auswahl erscheint unveraendert. Getippter Text bleibt offen, damit ein
   * Fokuswechsel die Eingabe nicht stillschweigend wegwirft.
   */
  fun blurField(field: StopField) {
    val state = _uiState.value
    if (state.activeField != field) return
    val selectedName = selectedStop(state, field)?.displayName
    if (state.draftQuery.isNotBlank() && state.draftQuery != selectedName) return
    suggestionJob?.cancel()
    suggestionToken += 1
    suggestionField = null
    suggestionQuery = null
    updateState {
      it.copy(activeField = null, draftQuery = "", suggestions = emptyList(), stopLoading = false)
    }
  }

  /**
   * Tippen in ein Feld: die Auswahl dieses Feldes faellt weg, denn der Text
   * beschreibt jetzt etwas anderes. Die Vorschlaege folgen der neuen Anfrage.
   * Ein Text, der exakt dem gespeicherten Namen entspricht, ist keine
   * Aenderung — dann bleibt die Auswahl stehen.
   */
  fun updateQuery(field: StopField, value: String) {
    val selectedName = selectedStop(_uiState.value, field)?.displayName
    if (selectedName != null && value == selectedName) {
      suggestionJob?.cancel()
      suggestionToken += 1
      suggestionField = null
      suggestionQuery = null
      updateState { state ->
        state.copy(
          activeField = field,
          draftQuery = value,
          suggestions = emptyList(),
          stopLoading = false,
          error = null,
        )
      }
      return
    }

    val query = value.trim()
    val refetchingSameQuery =
      field == suggestionField && query == suggestionQuery && query.length >= MIN_QUERY_LENGTH

    suggestionJob?.cancel()
    suggestionToken += 1
    val token = suggestionToken

    updateState { state ->
      state.copy(
        form =
          when (field) {
            StopField.START -> state.form.copy(from = null)
            StopField.DESTINATION -> state.form.copy(to = null)
          },
        activeField = field,
        draftQuery = value,
        suggestions = if (refetchingSameQuery) state.suggestions else emptyList(),
        stopLoading = query.length >= MIN_QUERY_LENGTH,
        error = null,
      )
    }

    if (query.length < MIN_QUERY_LENGTH) {
      suggestionField = null
      suggestionQuery = null
      return
    }

    suggestionField = field
    suggestionQuery = query
    suggestionJob =
      viewModelScope.launch {
        delay(DEBOUNCE_MS)
        if (token != suggestionToken) return@launch

        val stops =
          try {
            repository.findStops(query, localeProvider.current())
          } catch (error: CancellationException) {
            throw error
          } catch (error: TimetableException) {
            publishStopError(token, error)
            return@launch
          } catch (error: Exception) {
            publishStopError(token, TimetableException(TimetableException.INVALID_RESPONSE, error.message))
            return@launch
          }

        if (token != suggestionToken) return@launch
        // Doppelt gesichert: Zaehler und Zustand. Eine Antwort fuer ein anderes
        // Feld oder einen anderen Text schreibt nie.
        updateState { state ->
          if (state.activeField == field && state.draftQuery.trim() == query) {
            state.copy(suggestions = stops, stopLoading = false, error = null)
          } else {
            state
          }
        }
      }
  }

  /** Ein Vorschlag wurde angetippt: das Feld ist gefuellt, die Liste zu. */
  fun selectStop(field: StopField, stop: Stop) {
    suggestionJob?.cancel()
    suggestionToken += 1
    suggestionField = null
    suggestionQuery = null

    updateState { state ->
      state.copy(
        form =
          when (field) {
            StopField.START -> state.form.copy(from = stop)
            StopField.DESTINATION -> state.form.copy(to = stop)
          },
        activeField = null,
        draftQuery = "",
        suggestions = emptyList(),
        stopLoading = false,
        error = null,
      )
    }
  }

  fun updateDateTime(date: LocalDate, time: LocalTime, arrival: Boolean) {
    updateState { state ->
      state.copy(form = state.form.copy(date = date, time = time, arrival = arrival))
    }
  }

  /**
   * Die Suche des Nutzers. Ohne Start und Ziel passiert nichts; dieselbe
   * Anfrage laeuft nicht zweimal gleichzeitig, und nur die juengste Anfrage
   * darf ihr Ergebnis schreiben.
   *
   * Eine **neue** Suche meint neue Verbindungen: Auswahl weg, Blatt auf Peek,
   * `searchGeneration` hoch. Genau daran erkennt die Navigation, dass eine
   * offene Detail-Route zur alten Antwort gehoert.
   */
  fun search() {
    searchInternal(restoring = false, requestedSelection = null)
  }

  /**
   * Die letzte Suche nach einem Prozessneustart, genau einmal je ViewModel.
   *
   * Anders als [search] zaehlt sie nicht als neue Antwort: die offene
   * Detail-Route und die gespeicherte Auswahl bleiben stehen. Ist der Index in
   * der neuen Antwort nicht mehr enthalten, faellt die Auswahl weg und die
   * Blattstufe zurueck auf Peek; die Navigation raeumt die Route dann auf.
   */
  private fun reloadRestoredSearch(selection: Int?) {
    searchInternal(restoring = true, requestedSelection = selection)
  }

  private fun searchInternal(restoring: Boolean, requestedSelection: Int?) {
    val form = _uiState.value.form
    val from = form.from ?: return
    val to = form.to ?: return
    val request =
      SearchRequest(
        from = from,
        to = to,
        date = form.date,
        time = form.time,
        arrival = form.arrival,
        locale = localeProvider.current(),
      )
    val key = requestKey(request)
    if (searchJob?.isActive == true && runningSearchKey == key) return

    searchJob?.cancel()
    searchToken += 1
    val token = searchToken
    runningSearchKey = key

    // Eingabe beenden: die Maske ist abgeschickt, offene Vorschlaege gehoeren
    // zu keinem Feld mehr.
    suggestionJob?.cancel()
    suggestionToken += 1
    suggestionField = null
    suggestionQuery = null

    updateState { state ->
      state.copy(
        activeField = null,
        draftQuery = "",
        suggestions = emptyList(),
        stopLoading = false,
        connectionLoading = true,
        // Beim Nachladen bleibt die gespeicherte Auswahl stehen; sonst ist sie
        // mit der neuen Anfrage veraltet.
        selectedConnection = if (restoring) state.selectedConnection else null,
        reloadPending = restoring,
        error = null,
      )
    }

    searchJob =
      viewModelScope.launch {
        val result =
          try {
            repository.searchConnections(request)
          } catch (error: CancellationException) {
            throw error
          } catch (error: TimetableException) {
            publishSearchError(token, error)
            return@launch
          } catch (error: Exception) {
            publishSearchError(token, TimetableException(TimetableException.INVALID_RESPONSE, error.message))
            return@launch
          }

        if (token != searchToken) return@launch
        val connections = result.connections

        updateState { state ->
          // Die gespeicherte Auswahl zaehlt nur, solange sie noch gewollt ist:
          // hat der Nutzer das Detail waehrend des Nachladens geschlossen,
          // bleibt es zu. Ein Index hinter dem Ende der neuen Antwort wird
          // verworfen, statt auf eine andere Verbindung zu zeigen.
          val selectionStillWanted = !restoring || state.selectedConnection == requestedSelection
          val keptSelection =
            if (restoring && selectionStillWanted) {
              requestedSelection?.takeIf { it in connections.indices }
            } else {
              null
            }
          val keepSheetSnap =
            restoring && (requestedSelection == null || keptSelection != null)

          state.copy(
            connectionLoading = false,
            result = result,
            selectedConnection = keptSelection,
            sheetSnap = if (keepSheetSnap) state.sheetSnap else SheetSnap.PEEK,
            reloadPending = false,
            searchGeneration = if (restoring) state.searchGeneration else state.searchGeneration + 1,
            error = null,
          )
        }
      }
  }

  /** Ein Tipp auf eine Zeile. Ein Index ausserhalb des Ergebnisses ist veraltet. */
  fun selectConnection(index: Int) {
    updateState { state ->
      val connections = state.result?.connections.orEmpty()
      state.copy(selectedConnection = index.takeIf { it in connections.indices })
    }
  }

  fun closeDetail() {
    updateState { it.copy(selectedConnection = null) }
  }

  fun setSheetSnap(snap: SheetSnap) {
    updateState { it.copy(sheetSnap = snap) }
  }

  /** Die gespeicherte Haltestelle eines Feldes, falls es eine gibt. */
  private fun selectedStop(state: TimetableUiState, field: StopField): Stop? =
    when (field) {
      StopField.START -> state.form.from
      StopField.DESTINATION -> state.form.to
    }

  /** Jede Zustandsaenderung schreibt die Eingaben in den gespeicherten Zustand. */
  private fun updateState(transform: (TimetableUiState) -> TimetableUiState) {
    _uiState.update(transform)
    store.save(_uiState.value)
  }

  private fun publishStopError(token: Int, error: TimetableException) {
    if (token != suggestionToken) return
    updateState { state ->
      state.copy(
        suggestions = emptyList(),
        stopLoading = false,
        error = TimetableError.of(error),
      )
    }
  }

  private fun publishSearchError(token: Int, error: TimetableException) {
    if (token != searchToken) return
    updateState { state ->
      state.copy(
        connectionLoading = false,
        result = null,
        selectedConnection = null,
        // Auch ein gescheitertes Nachladen darf kein leeres Blatt auf Full
        // stehen lassen: die Meldung gehoert zur Liste.
        sheetSnap = SheetSnap.PEEK,
        reloadPending = false,
        error = TimetableError.of(error),
      )
    }
  }

  private fun requestKey(request: SearchRequest): String =
    listOf(
      request.from.id,
      request.to.id,
      request.dateParam,
      request.timeParam,
      request.arrivalParam,
      request.locale.apiValue,
    ).joinToString("|")

  companion object {
    /** Untergrenze der Haltestellensuche; darunter antwortet die API mit HTTP 400. */
    const val MIN_QUERY_LENGTH = 3

    /** Ruhezeit nach dem letzten Tastendruck. */
    const val DEBOUNCE_MS = 300L
  }
}
