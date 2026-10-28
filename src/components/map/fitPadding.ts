/**
 * Wohin die Kamera fährt, wenn eine Route (oder eine Etappe) ins Bild soll.
 *
 * Der Befund beim Lesen von `MapView`: die Rechnung stand zweimal da — im
 * Routen-Effekt (`paddingTopLeft`/`paddingBottomRight` symmetrisch um die
 * Unterkante des Sheets) und im Etappen-Effekt (Mitte zwischen Suchmaske und
 * Sheet). Beim selben `bottomInset` ergab das zwei verschiedene Ausschnitte:
 * die Route klebte am Sheet oder sie klebte in der Mitte. Hier ist es EINE
 * Regel, testbar ohne Leaflet.
 */

/**
 * Höchster Anteil der Kartenhöhe, den das Sheet beim Einpassen belegen darf.
 * Steht es ganz offen, soll die Route nicht in einen 100-px-Streifen gequetscht
 * werden — dann nimmt die Karte 30 %, der Rest bleibt unten verdeckt.
 */
export const MAX_BOTTOM_SHARE = 0.3;

/** Seitlicher Rand (px). */
export const PAD_X = 8;
/** Rand unter der Suchmaske (px). */
export const PAD_TOP = 4;

export interface Box {
  width: number;
  height: number;
}

export interface Insets {
  /** Breite links (Desktop: Suchspalte). */
  left?: number;
  /** Höhe oben (mobil: eingeklappte Suchmaske). */
  top?: number;
  /** Höhe unten (mobil: Sheet). */
  bottom?: number;
}

export interface FitPadding {
  topLeft: [number, number];
  bottomRight: [number, number];
  /** Sichtbarer Streifen zwischen Suchmaske und Sheet (px vom Kartenrand). */
  strip: { top: number; bottom: number };
  /** Mitte des sichtbaren Streifens — Ziel für Fokusflüge. */
  centerY: number;
}

/** Unterer Rand: nie mehr als das Sheet, nie mehr als 30 % der Höhe. */
export function clampBottomInset(bottom: number | undefined, height: number): number {
  return Math.min(Math.max(0, bottom ?? 0), Math.round(height * MAX_BOTTOM_SHARE));
}

/**
 * Einpass-Ränder so, dass die Route im SICHTBAREN Streifen zentriert wird.
 *
 * Leaflet verteilt den freien Platz gleichmäßig. Belegt das Sheet unten 35 %
 * und die Maske oben 20 %, landet eine symmetrisch gepolsterte Route bei 50 %
 * der Karte — also hinter dem Sheet. Deshalb wird der untere Rand bis zur Mitte
 * des Streifens aufgezogen; die Route sitzt dann exakt zwischen Maske und Sheet.
 */
export function fitPadding(box: Box, insets: Insets): FitPadding {
  const left = Math.max(0, insets.left ?? 0);
  const top = Math.max(0, insets.top ?? 0) + PAD_TOP;
  const bottom = clampBottomInset(insets.bottom, box.height);
  const stripTop = top;
  const stripBottom = Math.max(stripTop + 40, box.height - bottom);
  const centerY = (stripTop + stripBottom) / 2;
  return {
    topLeft: [left + PAD_X, top],
    bottomRight: [PAD_X, Math.max(PAD_X, box.height - centerY)],
    strip: { top: stripTop, bottom: stripBottom },
    centerY,
  };
}

/**
 * X-Ziel für Fokusflüge: Mitte der Fläche rechts der Suchspalte. Dieselbe
 * Rechnung wie `targetX` im Fokuspunkt-Effekt, nur einmal.
 */
export function focusX(box: Box, leftInset: number): number {
  const left = Math.max(0, leftInset) + 12;
  return left + Math.max(80, box.width - left - 12) / 2;
}
