/**
 * Long-Press auf der Karte: erst bewusst länger halten setzt einen Kartenpunkt.
 *
 * Warum: Ein kurzer Tipp ist mehrdeutig — er kann einen Bus treffen, das Popup
 * schließen oder einen Punkt setzen. Kam dabei ein Punkt heraus, landete man
 * beim Versuch, ein Popup wegzutippen, ungewollt in der Adresswahl (gemeldet
 * 12.11.). Erst 500 ms halten heißt: das war Absicht.
 */

/** So lange muss der Finger liegen, bis der Punkt erscheint. */
export const LONG_PRESS_MS = 500;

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
 * Ist die Zeit um? `now` kommt herein, damit Tests nicht warten müssen.
 *
 * Der Finger darf sich dabei bis `LONG_PRESS_SLOP_PX` bewegen: ein echter
 * Tipp zittert ein paar Pixel, besonders mit Handschuhen. Mehr ist eine
 * Wischgeste, und die gehört der Karte.
 */
export function isLongPress(
  start: LongPressState | null,
  now: number,
  x: number,
  y: number,
  ms: number = LONG_PRESS_MS,
  slopPx: number = LONG_PRESS_SLOP_PX,
): boolean {
  if (!start) return false;
  if (now - start.startedAt < ms) return false;
  return Math.hypot(x - start.x, y - start.y) <= slopPx;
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
