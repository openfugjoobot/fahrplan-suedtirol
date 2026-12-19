/**
 * Gemeinsame Bausteine der Perlenkette — dieselbe Achse, dieselben Knoten und
 * dieselben Schriftgroessen in Verbindungsdetails, Haltestellenfolge
 * (Fahrzeugverlauf) und Fahrtbegleiter.
 */

/** Spaltenraster jeder Zeile: schmale Achsen-Spalte, Haltestelle, Zeit. */
export const PEARL_ROW = "grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3";

/** Senkrechte Achse exakt in der Mitte der 18-px-Spalte. */
export const PEARL_AXIS = "fp-axis-draw absolute top-0 bottom-0 w-[3px]";
export const PEARL_AXIS_STYLE = { left: "9px", marginLeft: "-1.5px" } as const;

/** Halber Hauptknoten — so weit reichen die Achsen-Stummel an den Enden. */
export const PEARL_NODE_CENTER = 8;

export const PEARL_NODE_BASE = "fp-node-in relative z-10 shrink-0 rounded-full";

/** Hauptknoten: Start bzw. aktueller Halt offen, Ziel gefuellt. */
export const PEARL_NODE_MAIN_OPEN =
  "size-4 border-[3px] bg-[var(--surface)] ring-2 ring-[var(--surface)]";
export const PEARL_NODE_MAIN_FILLED =
  "size-4 border-0 ring-[3px] ring-[var(--surface)]";

/** Umstieg: gefuellt mit Wechselsymbol (wie im Fahrtbegleiter). */
export const PEARL_NODE_INTERCHANGE =
  "grid size-4 place-items-center border-0 ring-[3px] ring-[var(--surface)]";

/** Zwischenhalte: offen (kommend) oder gefuellt (schon gefahren). */
export const PEARL_NODE_SMALL_OPEN =
  "size-3 border-2 border-[var(--ink-muted)] bg-[var(--surface)] ring-2 ring-[var(--surface)]";
export const PEARL_NODE_SMALL_FILLED =
  "size-3 border-0 bg-[var(--ink-muted)] ring-2 ring-[var(--surface)]";

/** Schrift der Haupt- und Zwischenhalte. */
export const PEARL_NAME_MAIN = "break-words text-base font-semibold text-[var(--ink)]";
export const PEARL_NAME_SMALL = "min-w-0 break-words py-1 text-sm text-[var(--ink-muted)]";

export const PEARL_TIME_MAIN = "text-base font-bold tabular text-[var(--ink)]";
export const PEARL_TIME_SMALL = "whitespace-nowrap py-1 text-right text-sm tabular text-[var(--ink-muted)]";
