/**
 * Long-Press auf der Karte: erst bewusst länger halten setzt einen Kartenpunkt.
 *
 * Warum: Ein kurzer Tipp ist mehrdeutig — er kann einen Bus treffen, das Popup
 * schließen oder einen Punkt setzen. Kam dabei ein Punkt heraus, landete man
 * beim Versuch, ein Popup wegzutippen, ungewollt in der Adresswahl (gemeldet
 * 12.11.). Erst 500 ms halten heißt: das war Absicht.
 */

/** Zieht der Finger weiter, ist es eine Kartenbewegung, kein Halten. */
export const LONG_PRESS_SLOP_PX = 10;

export interface LongPressState {
  /** Zeitpunkt des Aufsetzens (ms, aus `performance.now()`). */
  startedAt: number;
  /** Startposition in Bildschirmpixeln. */
  x: number;
  y: number;
}

/**
 * Hat sich der Finger zu weit bewegt (Wischgeste)? Dann ist der Halte-Vorgang
 * abzubrechen, statt später doch noch einen Punkt zu setzen.
 */
export function movedTooFar(
  start: LongPressState | null,
  x: number,
  y: number,
  slopPx: number = LONG_PRESS_SLOP_PX,
): boolean {
  if (!start) return false;
  return Math.hypot(x - start.x, y - start.y) > slopPx;
}
