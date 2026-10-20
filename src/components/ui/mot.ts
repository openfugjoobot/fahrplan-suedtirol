import type { IconName } from "./Icon";

/** Verkehrsmittel einer Linie oder Haltestelle — unabhängig von der EFA-Schreibweise. */
export type MotKind = "train" | "bus" | "cableway" | "walk";

/** Reihenfolge der Filter-Chips in der Suchmaske. */
export const MOT_ORDER = ["bus", "train", "cableway", "walk"] as const satisfies readonly MotKind[];

const ICONS: Record<MotKind, IconName> = {
  train: "train-front",
  bus: "bus",
  cableway: "cable-car",
  walk: "footprints",
};

/** Token-Farbe je Gattung (siehe styles/tokens.css). */
const COLORS: Record<MotKind, string> = {
  train: "var(--line-train)",
  bus: "var(--line-bus)",
  cableway: "var(--line-cable)",
  walk: "var(--ink-muted)",
};

export function motIcon(kind: MotKind): IconName {
  return ICONS[kind];
}

export function motColor(kind: MotKind): string {
  return COLORS[kind];
}

/**
 * Ein einzelner Code aus der EFA-Symbolspalte (motType / modes).
 * Symbol 2 S-Bahn, 3 Bus, 6 Zug, 11 Zahnradbahn, 12 Seilbahn.
 * `0`/`1` (Zug, S-Bahn) und `8` (Seil-/Zahnradbahn bei der STA) kommen
 * in Haltestellenlisten zusätzlich vor.
 */
function kindOfCode(code: number): MotKind {
  if (code === 0 || code === 1 || code === 2 || code === 6) return "train";
  if (code === 8 || code === 11 || code === 12) return "cableway";
  if (code >= 50 && code <= 59) return "train";
  if (code >= 90 && code <= 99) return "walk";
  return "bus";
}

/** Zug > Seilbahn > Bus > Fußweg. */
const PRIORITY: Record<MotKind, number> = { walk: 0, bus: 1, cableway: 2, train: 3 };

/**
 * EFA liefert Codes als Komma-Liste ("5,6,8,17"). Ausgewertet wird **nur** der
 * Code, nie der Name. Bei mehreren Codes gewinnt Zug über Seilbahn über Bus.
 */
export function motKind(modes: string | undefined): MotKind {
  // Number("") ist 0 — leere Einträge dürfen nicht als Zug zählen.
  const codes = String(modes ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map(Number)
    .filter((code) => Number.isFinite(code));

  if (codes.length === 0) return "bus";

  let best: MotKind = kindOfCode(codes[0]);
  for (const code of codes.slice(1)) {
    const kind = kindOfCode(code);
    if (PRIORITY[kind] > PRIORITY[best]) best = kind;
  }
  return best;
}
