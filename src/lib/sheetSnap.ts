/**
 * Einrasten einer Ziehbewegung — die Entscheidung, ohne DOM und ohne React.
 *
 * Vorher stand die Regel in `sheetGeometry.ts` direkt neben den DOM-Messungen
 * (`getComputedStyle`, `getBoundingClientRect`). Damit lag sie in jsdom still:
 * `sheetDragLimit()` liefert dort immer 0, und jeder Test hätte nur die
 * Sonderbehandlung für „kein Browser" geprüft. Hier ist es reine Rechnung.
 */

/**
 * Anteil der Zieh-Obergrenze, ab dem die Geste als „ganz aufziehen" gilt.
 * Mit zwei Stufen ist das ehrlicher als „nächstgelegene": man zieht entweder
 * kurz (Abbruch) oder ganz auf.
 */
export const SNAP_FULL_THRESHOLD = 0.62;

/**
 * Einrasten nach dem Ziehen: unter 62 % zurück auf peek, darüber ganz auf.
 * Ohne gültige Grenze (0, noch nicht gemessen) gilt immer `peek` — ein Blatt
 * darf nicht auf gut Glück ganz aufgehen.
 */
export function snapForHeight(px: number, limit: number): "peek" | "full" {
  if (!(limit > 0)) return "peek";
  return px / limit >= SNAP_FULL_THRESHOLD ? "full" : "peek";
}
