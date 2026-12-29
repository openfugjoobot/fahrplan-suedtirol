package com.fugjoo.fahrplan.domain.model

/**
 * Echtzeit-Aussage zu einem Halt.
 *
 * Die Union ist die Regel, nicht die Bequemlichkeit: „puenktlich“ darf nur
 * gesagt werden, wenn eine Zahl gemessen wurde (`Known`, auch `Known(0)`).
 * Fehlt die Prognose oder ist sie unlesbar, ist es `Unknown` — nie stillschweigend
 * 0. Im Web erzwingt das `src/domain/punctuality.ts`, hier der Typ.
 */
sealed interface Punctuality {
  /** Gemessene Verspaetung in Minuten; negativ heisst zu frueh. */
  data class Known(val delayMin: Int) : Punctuality

  /** Keine (lesbare) Prognose. Die UI sagt das, statt Puenktlichkeit zu behaupten. */
  data object Unknown : Punctuality
}
