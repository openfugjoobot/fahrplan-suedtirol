package com.fugjoo.fahrplan.ui.navigation

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable

/**
 * Die drei Ziele des Prototyps als typisierte Navigation-3-Schluessel.
 *
 * Es gibt genau einen Back-Stack (Navigation 3). Die Auskunft liegt unten,
 * die Suche kommt darueber, das Detail zuletzt. Die Blattstufe ist **kein**
 * Ziel: Peek und Full sind Zustaende desselben Bildschirms, keine zweite
 * Ebene. Deshalb steht sie im ViewModel und nicht auf dem Stapel.
 *
 * Alle drei sind `@Serializable`, weil `rememberNavBackStack` den Stapel ueber
 * Prozessgrenzen traegt.
 */
@Serializable data object TimetableRoute : NavKey

/** Die geoeffnete Suche; liegt beim Kaltstart oben. */
@Serializable data object SearchRoute : NavKey

/**
 * Das Detail der Verbindung an [index] der aktuellen Antwort.
 *
 * Der Index zeigt auf `state.result.connections`. Nach einer neuen Suche oder
 * einem Prozessneustart ohne Antwort kann er ins Leere zeigen; die Navigation
 * raeumt solche Routen weg, statt eine andere Verbindung zu zeigen.
 */
@Serializable data class ConnectionDetailRoute(val index: Int) : NavKey
