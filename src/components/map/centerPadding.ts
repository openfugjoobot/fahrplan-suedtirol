/**
 * Ziel in das sichtbare Feld der Karte rücken.
 *
 * Die Karte ist selten frei: links steht die Suchspalte, unten liegt das Blatt
 * mit den Abfahrten. Zentriert man auf die reine Kartenmitte, verschwindet der
 * Treffer hinter dem Panel. Deshalb rechnet `easeTo` mit `padding`, und der
 * Zielpunkt landet zwischen den Rändern.
 *
 * Gilt für Haltestellen und Fahrzeuge gleichermaßen (Wunsch 12.11.: ein
 * angetipptes Fahrzeug soll wie eine Haltestelle ins Bild rücken).
 */
export interface CenterInsets {
  left: number;
  top: number;
  bottom: number;
}

export interface CenterBox {
  width: number;
  height: number;
}

/**
 * Innenabstände der Karte aus den Insets.
 *
 * 8 px weniger an den Rändern: `easeTo` klemmt am Rand, und ein Ziel genau auf
 * der Kante wirkt angeschnitten.
 */
export function centerPadding(
  box: CenterBox,
  insets: CenterInsets,
  stripBottom: number,
): { left: number; right: number; top: number; bottom: number } {
  return {
    left: Math.max(0, insets.left - 8),
    right: 8,
    top: Math.max(0, insets.top),
    bottom: Math.max(0, box.height - stripBottom),
  };
}
