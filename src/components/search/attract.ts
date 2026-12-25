/**
 * Zeitachse der automatischen Zieh-Andeutung auf der Landing Page.
 *
 * Reine Rechnung, damit die Fälle („Ziel ist markiert, solange der Faden
 * zuläuft") ohne rAF und ohne Karte prüfbar sind — dieselbe Trennung wie bei
 * `ringLayout` und `ringThread`.
 */
export interface Vec2 {
  x: number;
  y: number;
}

export interface AttractFrame {
  /** Punkt, an dem der Faden gerade hängt (Prozent der Bühne). */
  punkt: Vec2;
  /** Kreis, der als Ziel leuchtet — `null`, sobald der Faden zurückzieht. */
  targetId: string | null;
}

/** Weiches Auslaufen für die Attract-Geste. */
export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Ein Bild der Andeutung.
 *
 * 0–0,45  Faden zieht vom Start zum Ziel
 * 0,45–0,68  er hängt am Ziel
 * 0,68–0,9  er zieht zurück
 *
 * Das Ziel leuchtet von Anfang an mit, solange der Faden darauf zuläuft. Vorher
 * war es nur im kurzen Stück zwischen 0,45 und 0,68 markiert; beim Heranziehen
 * sah man einen Faden ohne Ziel (gemeldet 25.12.).
 */
export function attractFrame(t: number, a: Vec2, b: Vec2, zielId: string): AttractFrame {
  let punkt = a;
  if (t < 0.45) {
    const k = easeOutCubic(t / 0.45) * 0.92;
    punkt = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  } else if (t < 0.68) {
    punkt = b;
  } else if (t < 0.9) {
    const k = (t - 0.68) / 0.22;
    punkt = { x: b.x + (a.x - b.x) * k, y: b.y + (a.y - b.y) * k };
  }
  return { punkt, targetId: t < 0.68 ? zielId : null };
}
