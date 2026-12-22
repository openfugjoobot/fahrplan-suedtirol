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

/*
  EIN Satz Klassen fuer alle Kreise der Schnellwahl — Standort, Halte und
  Plus. Vorher hatte der Standort eine eigene, breitere Umrandung (`ring-4`),
  waehrend die Halte `ring-2` trugen; jetzt ist die Umrandung ueberall
  dieselbe (gemeldet 18.12.).
*/
/** Lage des Kreises: absolut, auf seinen Mittelpunkt zentriert. */
export const RING_NODE_BUTTON = `absolute left-0 top-0 z-20 -translate-x-1/2 -translate-y-1/2 ${STOP_NODE_BASE}`;
export const RING_NODE_IDLE = STOP_NODE_IDLE;
export const RING_NODE_HIGHLIGHT = STOP_NODE_HIGHLIGHT;
/** Ziel der Suche: gefuellt blau (wie in der Perlenkette). */
export const RING_NODE_GOAL =
  "border-[var(--brand)] bg-[var(--brand)] text-[var(--on-line)]";
/** Ziel unter dem Finger oder eingerastet: zusaetzlich ein heller Ring. */
export const RING_NODE_GOAL_HIGHLIGHT =
  "border-[var(--brand)] bg-[var(--brand)] text-[var(--on-line)] ring-2 ring-[var(--brand-soft)]";

/**
 * Kreis einer NICHT angezeigten Suche: er tritt hinter den Faden zurueck.
 * Dieselbe Optik wie die ausgegrauten Haltestellen auf der Karte, sobald eine
 * Route gezeigt wird (`applyDim`: grayscale plus 45 % Deckkraft). `z-0` legt
 * ihn unter den Faden (SVG `z-10`); beim Anfassen kommt er wieder nach vorn und
 * in Farbe, damit man sieht, dass er antippbar ist.
 */
export const DIM_NODE =
  "z-0 opacity-[0.45] grayscale hover:z-20 hover:opacity-100 hover:grayscale-0 focus-within:z-20 focus-within:opacity-100 focus-within:grayscale-0";
