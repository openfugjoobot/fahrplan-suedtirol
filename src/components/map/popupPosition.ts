/**
 * Wohin die Karte fährt beziehungsweise schiebt, wenn eine Haltestelle getippt
 * wird — und wo der Popover-Kopf dann sitzt.
 *
 * Aus `MapView` herausgezogen, weil dort drei Rechnungen standen, die alle
 * denselben Streifen brauchten, aber unterschiedlich mit ihm umgingen: die
 * erste Pan-Bewegung (`clamp` auf den Streifen), das Nachzentrieren nach dem
 * Öffnen (Kopf unter der Suchmaske, Marker nicht am unteren Rand) und die
 * Öffnungsverzögerung. Hier ist es eine Regel, testbar ohne Leaflet.
 */

/** Kleinster Abstand des Markers zur Unterkante des Streifens (px). */
const BOTTOM_GUARD = 24;
/** Kleinster Abstand zwischen Popover-Kopf und Suchmaske (px). */
const HEAD_GAP = 10;

export interface Strip {
  top: number;
  bottom: number;
}

/**
 * Vertikales Ziel für den Marker beim Antippen: Mitte des sichtbaren Streifens,
 * aber mindestens 40 px unter der Kante (sonst klebt der Marker an der Maske)
 * und höchstens 24 px über der Unterkante (sonst am Sheet).
 *
 * `popupHeight` (optional): das Popover waechst vom Marker nach OBEN, sein
 * Kopf muss unter die Suchmaske passen. Kennt man die Höhe, ist der Marker
 * nicht mehr die Zielmitte, sondern der Bezugspunkt darüber. Ohne diesen Wert
 * landete der Kopf beim ersten Tipp hinter der Maske und die Korrektur kam
 * erst beim zweiten — gemeldet am 28.10.
 */
export function stopTargetY(strip: Strip, popupHeight = 0): number {
  const mid = strip.top + (strip.bottom - strip.top) / 2;
  // Untere Grenze gewinnt: in einem kurzen Streifen (Sheet fast offen) waere
  // „40 px unter der Maske" sonst hinter dem Sheet.
  const lowest = strip.bottom - BOTTOM_GUARD;
  const mitKopf = Math.max(mid, strip.top + popupHeight + HEAD_GAP);
  return Math.max(strip.top + 40, Math.min(mitKopf, lowest), Math.min(lowest, strip.top + 40));
}

/**
 * Wie weit die Karte schieben muss, damit der Marker auf `targetY` sitzt.
 * Positive Werte schieben die Karte nach unten (Marker wandert nach unten).
 */
export function panDelta(point: { x: number; y: number }, box: { width: number }, targetY: number): { dx: number; dy: number } {
  return {
    dx: Math.round(point.x - box.width / 2),
    dy: Math.round(point.y - targetY),
  };
}

/** Ab dieser Verschiebung lohnt keine Bewegung (Rundung, Zittern). */
export const MOVE_EPSILON = 2;

/** Wahr, wenn die Bewegung so klein ist, dass sie sichtbar nichts tut. */
export function isNegligible(delta: { dx: number; dy: number }): boolean {
  return Math.abs(delta.dx) < MOVE_EPSILON && Math.abs(delta.dy) < MOVE_EPSILON;
}

/**
 * Ziel für das Nachzentrieren, nachdem der Popover offen ist und seine Höhe
 * bekannt ist. Das Popover wächst vom Marker nach OBEN — ohne diesen Blick
 * landete sein Kopf unter der Suchmaske.
 *
 * Zwei Bedingungen: Kopf unter der Maske (`minY`), Marker nicht am unteren
 * Rand. Beides gemessen, nicht geschätzt; deshalb stimmt es auch bei zwei
 * oder drei Abfahrten im Popover.
 */
export function popupCenterTarget(strip: Strip, popupHeight: number): number {
  const target = strip.top + popupHeight + HEAD_GAP;
  const lowest = strip.bottom - BOTTOM_GUARD;
  // Ein Popover, das hoeher ist als der Streifen, laesst sich nicht unter die
  // Maske bringen — dann bleibt es so weit unten wie moeglich, statt hinter
  // dem Sheet zu verschwinden.
  if (target > lowest) return Math.max(lowest, strip.top);
  const mid = strip.top + (strip.bottom - strip.top) / 2;
  return Math.max(target, Math.min(mid, lowest));
}
