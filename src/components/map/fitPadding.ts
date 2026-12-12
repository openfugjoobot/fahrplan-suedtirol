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
 *
 * 0.55 statt 0.3 (gemeldet 30.10.). Mit 30 % rechnete das Einpassen mit einer
 * Karte, die es so gar nicht gibt: mobil steht das Abfahrts-/Detailblatt bei
 * `peek` schon auf rund der Haelfte, das Sheet verdeckte den Sueden der Route
 * (Neumarkt unter der Blattkante). Der Deckel bleibt nur fuer den Extremfall
 * „Blatt ganz offen und Karte waere nur noch ein Streifen".
 */
export const MAX_BOTTOM_SHARE = 0.55;

/** Seitlicher Rand (px). */
export const PAD_X = 8;
/** Rand unter der Suchmaske (px). */
export const PAD_TOP = 14;

/**
 * Kleinstes Kartenfeld, in das eine Route noch eingepasst wird (px).
 *
 * Unterhalb dieser Breite ist die Spalte breiter als der Platz, der ihr
 * bleibt (gemessen 07.12.: bei 900 px Fensterbreite standen Liste und Detail
 * bei 24 und 456 px, der linke Rand war 888 — es blieben 12 px). Die Zoomstufe
 * wird dann aus 12 px gerechnet, und der Pixelversatz `offsetX` schiebt den
 * Kartenmittelpunkt bei dieser kleinen Zoomstufe um Hunderte Kilometer nach
 * Westen: Die Route lag bei Zürich/Mailand statt in Meran.
 *
 * Deshalb: passt der Streifen nicht, wird der linke Rand ignoriert und die
 * Route in der ganzen Karte eingepasst. Ein kleiner, ehrlicher Ausschnitt ist
 * besser als ein Ausschnitt in einem anderen Land.
 */
export const MIN_ROUTE_STRIP = 160;

/**
 * Linker Rand, der wirklich benutzt wird.
 *
 * Dieselbe Regel für Einpassen (`fitPadding`) und Fokusflüge (`focusX`),
 * damit beide nicht auseinanderlaufen.
 */
export function effectiveLeft(box: Box, leftInset: number | undefined): number {
  const left = Math.max(0, leftInset ?? 0);
  return box.width - left - PAD_X < MIN_ROUTE_STRIP ? 0 : left;
}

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
 * der Karte — also hinter dem Sheet. Deshalb wird der untere Rand so
 * aufgezogen, dass die Rechteckmitte GENAU auf `centerY` des sichtbaren
 * Streifens liegt (Herleitung bei `bottomRight`).
 */
export function fitPadding(box: Box, insets: Insets): FitPadding {
  const left = effectiveLeft(box, insets.left);
  const top = Math.max(0, insets.top ?? 0) + PAD_TOP;
  const bottom = clampBottomInset(insets.bottom, box.height);
  const stripTop = top;
  const stripBottom = Math.max(stripTop + 40, box.height - bottom);
  /*
    Mitte des SICHTBAREN Streifens — das Ziel, auf das die Route eingepasst
    wird (waagerecht und senkrecht).

    Die Raender selbst bleiben die ECHTEN (siehe unten); `topLeft` dient also
    nicht mehr als Fit-Rechteck, sondern nur noch als Beschreibung der
    verdeckten Flaechen.
  */
  const centerY = (stripTop + stripBottom) / 2;
  return {
    topLeft: [left + PAD_X, top],
    /*
      Der untere Rand ist der ECHTE Rand (Sheet), nicht der aufgezogene Wert.

      Achtung, die Naemlichkeiten der Form: `topLeft[0]` ist der Rand LINKS,
      `bottomRight[0]` ist der Rand RECHTS. Wer `bottomRight[0]` als `left`
      einsetzt, bekommt eine Route, die rechts am Bildrand klebt — genau das
      war am 29.10. in der gebauten App zu sehen.

      (Frueher stand hier die symmetrische Rechnung `height + top - 2*centerY`.
      Sie stammt aus MapLibres `fitBounds` und gilt fuer `fitRoute` nicht mehr:
      das rechnet den Ausschnitt selbst und braucht die echten Raender, sonst
      schrumpft der freie Streifen auf 40 px.)
    */
    bottomRight: [PAD_X, Math.max(PAD_X, bottom)],
    strip: { top: stripTop, bottom: stripBottom },
    centerY,
  };
}

/**
 * X-Ziel für Fokusflüge: Mitte der Fläche rechts der Suchspalte. Dieselbe
 * Rechnung wie `targetX` im Fokuspunkt-Effekt, nur einmal.
 */
export function focusX(box: Box, leftInset: number): number {
  const left = effectiveLeft(box, leftInset) + 12;
  return left + Math.max(80, box.width - left - 12) / 2;
}
