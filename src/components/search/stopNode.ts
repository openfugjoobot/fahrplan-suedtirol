/**
 * Gemeinsame Optik der Haltestellen-Kugeln in Schnellwahl und Suchmaske:
 * runder Knopf mit Rand, hellem Kern, Schatten und Gattungssymbol.
 */
export const STOP_NODE_BASE =
  "grid place-items-center rounded-full border shadow-[var(--shadow-panel)] transition-[width,height,border-color,box-shadow,transform] duration-[var(--motion-base)] ease-[var(--ease-out)]";
export const STOP_NODE_IDLE =
  "border-[var(--line)] bg-[var(--surface)] text-[var(--brand)]";
export const STOP_NODE_HIGHLIGHT =
  "border-[var(--brand)] bg-[var(--surface)] text-[var(--brand)] ring-2 ring-[var(--brand)]";
