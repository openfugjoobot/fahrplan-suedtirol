/**
 * Geometrie des mobilen Bottom-Sheets — eine Quelle für Höhe, Zieh-Grenze und
 * Karten-Inset. Vorher stand die Stufen-Tabelle in `DragSheet` und die
 * Höhenrechnung noch einmal in `useSearchView`; beide konnten auseinanderlaufen.
 */
import { snapForHeight } from "./sheetSnap";
import { SEL } from "./sheetMarkers";

/** Zwei Stufen als Anteil der verfügbaren Höhe: klein oder ganz. */
export const SHEET_SNAP = { peek: 0.35, full: 1 } as const;
export type SheetSnap = keyof typeof SHEET_SNAP;

/**
 * Dauer der Hoehenanimation des Sheets — muss zum Sheet-Token
 * (`--motion-base`, 200 ms) in `src/styles/tokens.css` passen. Wer das Token
 * aendert, aendert hier mit; sonst misst `applySheetInset` wieder ein
 * Zwischenbild statt des Endes.
 */
export const SHEET_MOTION_MS = 200;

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
  /* Kein Browser (SSR, jsdom): die Grenze ist unbekannt, nicht 0 — sonst
     rastete jede Geste in Tests und beim ersten Rendern auf `full`. */
  if (typeof window === "undefined") return 0;
  const chrome = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--chrome-top"),
  );
  const top = Number.isFinite(chrome) && chrome > 0 ? chrome : FALLBACK_CHROME;
  return Math.max(0, window.innerHeight - top - 8);
}

/**
 * Einrasten nach dem Ziehen. Die Regel selbst steht in `sheetSnap.ts` (rein,
 * testbar) — hier kommt nur die gemessene Zieh-Grenze dazu. Der `|| 1`-Trick
 * ist entfallen: bei Grenze 0 galt er als erfüllt und das Blatt sprang auf.
 */
export function nearestSnap(px: number): SheetSnap {
  return snapForHeight(px, sheetDragLimit());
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
  /*
    Das SICHTBARE Blatt messen, nicht das erste im DOM.

    Mobil liegen zwei Blätter im Baum: die Liste (bei offenem Detail nur
    `invisible`, behält aber ihre Geometrie) und das Detail. `querySelector`
    nahm immer die Liste — der Karten-Inset blieb damit auf „full", obwohl das
    Detail auf `peek` stand, und die Kamera passte die Route nie neu ein
    (gemessen 12.12.: Route blieb 24 px zu hoch, Refit blieb aus).
  */
  const element =
    typeof document === "undefined"
      ? null
      : ([...document.querySelectorAll<HTMLElement>(SEL.dragSheet)].find((el) => {
          if (el.getClientRects().length === 0) return false;
          const style = getComputedStyle(el);
          return style.visibility !== "hidden" && style.display !== "none";
        }) ?? null);
  if (element) {
    const rect = element.getBoundingClientRect();
    const covered = Math.round(window.innerHeight - rect.top);
    if (covered > 0) return covered;
  }
  return Math.round(sheetMaxMobile() * snapRatio(snap));
}
