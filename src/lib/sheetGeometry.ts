/**
 * Geometrie des mobilen Bottom-Sheets — eine Quelle für Höhe, Zieh-Grenze und
 * Karten-Inset. Vorher stand die Stufen-Tabelle in `DragSheet` und die
 * Höhenrechnung noch einmal in `useSearchView`; beide konnten auseinanderlaufen.
 */

/** Zwei Stufen als Anteil der verfügbaren Höhe: klein oder ganz. */
export const SHEET_SNAP = { peek: 0.35, full: 1 } as const;
export type SheetSnap = keyof typeof SHEET_SNAP;

/** Höhe einer Stufe als Anteil (0–1). */
export function snapRatio(snap: SheetSnap): number {
  return SHEET_SNAP[snap];
}

/** Fallback für den Topbereich (Topbar + Suchmaske), wenn nichts gemessen ist. */
const FALLBACK_CHROME = 52 + 56;

/**
 * Sheet-Höhe laut Layout: Fenster minus Topbar minus 56 px Luft. Deckt sich mit
 * `--sheet-max-mobile` aus den Tokens — also die Höhe, die das Sheet bei `full`
 * tatsächlich einnimmt, und damit die richtige Zahl für den Karten-Inset.
 */
export function sheetMaxMobile(): number {
  if (typeof window === "undefined") return 0;
  return Math.max(0, window.innerHeight - FALLBACK_CHROME);
}

/**
 * Zieh-Obergrenze: zusätzlich die real gemessene Suchmaske (`--chrome-top`) und
 * 8 px Luft — gezogen wird bis unter die Maske, nicht dahinter.
 */
export function sheetDragLimit(): number {
  if (typeof window === "undefined") return 0;
  const chrome = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--chrome-top"),
  );
  const top = Number.isFinite(chrome) && chrome > 0 ? chrome : FALLBACK_CHROME;
  return Math.max(0, window.innerHeight - top - 8);
}

/**
 * Einrasten nach dem Ziehen: unter 62 % zurück auf peek, darüber ganz auf.
 * Mit nur zwei Stufen ist das ehrlicher als „nächstgelegene“ — man zieht
 * entweder kurz (Abbruch) oder ganz auf.
 */
export function nearestSnap(px: number): SheetSnap {
  return px / (sheetDragLimit() || 1) >= 0.62 ? "full" : "peek";
}

/**
 * Karten-Inset einer Stufe in Pixel (untere Kante des Sheets).
 *
 * Bevorzugt wird die REAL gemessene Höhe des Sheets: die CSS-Höhe beruht auf
 * `100dvh` (dynamischer Viewport), unsere Rechnung auf `window.innerHeight`.
 * Auf Geräten mit ein- und ausfahrender Adressleiste wichen die um 50–100 px
 * ab — der sichtbare Kartenstreifen war zu groß und der eigene Standort lag
 * unter dem Sheet. Das Rechteck bringt beides auf dieselbe Grundlage; nur wenn
 * das Sheet (noch) nicht gerendert ist, wird gerechnet.
 */
export function sheetInsetFor(snap: SheetSnap): number {
  const element =
    typeof document === "undefined"
      ? null
      : document.querySelector<HTMLElement>("[data-testid='drag-sheet']");
  if (element) {
    const rect = element.getBoundingClientRect();
    const covered = Math.round(window.innerHeight - rect.top);
    if (covered > 0) return covered;
  }
  return Math.round(sheetMaxMobile() * snapRatio(snap));
}
