package com.fugjoo.fahrplan.domain.rule

import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Punctuality

/**
 * Die Fachregeln der Verbindungsliste — ohne UI, ohne Uhr, ohne Netz.
 *
 * Zwei Entscheidungen liegen hier statt in der Zeile, weil sie fuer Liste,
 * Detail und spaetere Ansichten dieselben bleiben muessen:
 *
 * 1. Ein Fussweg ist kein Umstieg. EFA fuehrt den Weg zur Haltestelle als
 *    eigene Etappe (`modeType` 99 oder 100); „Fussweg -> Bus“ ist ein
 *    Einstieg, kein Wechsel. Wer `legs.size - 1` zaehlt, verspricht einen
 *    Umstieg, den es nicht gibt.
 * 2. „Puenktlich“ folgt nur aus einer gemessenen Prognose ([Punctuality.Known],
 *    auch `Known(0)`). [Punctuality.Unknown] bleibt stumm, auch wenn EFA eine
 *    Pseudo-Echtzeit mitschickt, die der Planzeit gleicht.
 */
private val WalkModeTypes = setOf("99", "100")

/** Die Etappe ist eine Fahrt mit Fahrzeug, kein Fussweg. */
fun isRideLeg(leg: Leg): Boolean = leg.modeType?.trim() !in WalkModeTypes

/**
 * Umstiege einer Verbindung: die Zahl der Fahrten-Wechsel, nicht der Etappen.
 * Nie negativ — eine Verbindung aus einem Fussweg hat keinen Umstieg.
 */
fun countInterchanges(legs: List<Leg>): Int = (legs.count(::isRideLeg) - 1).coerceAtLeast(0)

/** Was unter der grossen Uhrzeit steht. */
enum class TimeHint {
  /** Keine Prognose: die Zeile sagt nichts ueber Puenktlichkeit. */
  NONE,

  /** Gemessen und ohne Abweichung. */
  PUNCTUAL,

  /** Gemessene Abweichung; negativ heisst zu frueh. */
  DELAY,
}

/**
 * Die drei Teile einer Uhrzeit: der grosse Wert, die Planzeit darunter (nur
 * wenn sie sich unterscheidet) und der Hinweis.
 *
 * [main] ist die erwartete Zeit, sobald EFA eine liefert, sonst die Planzeit.
 * [planned] bleibt leer, wenn der Hinweis ohne sie auskaeme — sonst stuende
 * dieselbe Uhrzeit zweimal untereinander.
 */
data class TimeDisplay(
  val main: String,
  val planned: String?,
  val hint: TimeHint,
  val delayMin: Int,
)

/** Platzhalter, wenn EFA weder Plan- noch Echtzeit geliefert hat. */
private const val MISSING_TIME = "–"

/**
 * Zerlegt Planzeit, Echtzeit und die Puenktlichkeits-Union in die Anzeige.
 *
 * Die Zeiten werden unveraendert uebernommen, auch ueber Mitternacht
 * (`23:58` -> `00:03`): EFA liefert beide bereits als Uhrzeit, und der Delta
 * steht in der Union. Hier wird nichts nachgerechnet, damit eine
 * Mitternachtsfahrt nicht als `1435` Minuten Verspaetung endet.
 */
fun timeDisplay(planned: String?, realtime: String?, punctuality: Punctuality): TimeDisplay {
  val real = realtime?.takeIf { it.isNotBlank() }
  val plan = planned?.takeIf { it.isNotBlank() }
  val main = real ?: plan ?: MISSING_TIME

  return when (punctuality) {
    Punctuality.Unknown -> TimeDisplay(main = main, planned = null, hint = TimeHint.NONE, delayMin = 0)
    is Punctuality.Known ->
      if (punctuality.delayMin == 0) {
        TimeDisplay(main = main, planned = null, hint = TimeHint.PUNCTUAL, delayMin = 0)
      } else {
        TimeDisplay(
          main = main,
          planned = plan?.takeIf { it != main },
          hint = TimeHint.DELAY,
          delayMin = punctuality.delayMin,
        )
      }
  }
}
