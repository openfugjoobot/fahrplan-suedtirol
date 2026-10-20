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

/** Ein einzelner EFA-MOT-Code. STA nutzt: 0/1 Zug, 5–7 Bus, 11/12 Seilbahn, 9x Fußweg. */
function kindOfCode(code: number): MotKind {
  if (code === 0 || code === 1) return "train";
  if (code === 11 || code === 12) return "cableway";
  if (code >= 40 && code <= 59) return "train";
  if (code >= 90 && code <= 99) return "walk";
  return "bus";
}

/** Zug > Seilbahn > Bus > Fußweg. */
const PRIORITY: Record<MotKind, number> = { walk: 0, bus: 1, cableway: 2, train: 3 };

/**
 * EFA liefert MOT-Codes als Komma-Liste ("0,5,6,7,17"). Es wird **nur** der
 * Code ausgewertet, nie der Name. Bei mehreren Codes gewinnt Zug über
 * Seilbahn über Bus; Fußweg zählt nur, wenn nichts anderes dabei ist.
 */
export function motKind(modes: string | undefined): MotKind {
  // Number("") ist 0 — leere Einträge würden sonst als Zug zählen.
  const codes = String(modes ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map(Number)
    .filter((code) => Number.isFinite(code));
  if (codes.length === 0) return "bus";
  const kinds = codes.map(kindOfCode);
  // Reducer startet beim ersten echten Code: Zug > Seilbahn > Bus > Fußweg.
  return kinds.reduce((winner, kind) => (PRIORITY[kind] > PRIORITY[winner] ? kind : winner));
}
