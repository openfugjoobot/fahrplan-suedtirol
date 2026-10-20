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
 * EFA-"Symbol"-Codes (motType in Linien/Abfahrten, modes an Haltestellen):
 * 8 Seil-/Zahnradbahn, 11 Zahnradbahn, 12 Seilbahn, 0/1/2/6 Zug, 3/5/7 Bus.
 * `6` steht bei der STA auch auf Regionalbussen — es ist trotzdem kein
 * Seilbahn-Code und darf `8` nie überstimmen.
 */
const CABLE_CODES = new Set([8, 11, 12]);
const TRAIN_CODES = new Set([0, 1, 2, 6]);

function parseCodes(modes: string | undefined): number[] {
  // Number("") ist 0 — leere Einträge dürfen nicht als Zug zählen.
  return String(modes ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map(Number)
    .filter((code) => Number.isFinite(code));
}

/**
 * Verkehrsmittel ausschließlich aus den Codes, nie aus dem Namen.
 * Reihenfolge: Seilbahn (`8`/`11`/`12`) > Zug (`0`/`1`/`2`/`6`) > Bus.
 * Eine Haltestelle mit Seilbahn-Code zeigt also Seilbahn, auch wenn dort
 * zusätzlich Busse oder Züge halten; Fußweg zählt nur ohne alles andere.
 */
export function motKind(modes: string | undefined): MotKind {
  const codes = parseCodes(modes);
  if (codes.length === 0) return "bus";

  if (codes.some((code) => CABLE_CODES.has(code))) return "cableway";
  if (codes.some((code) => TRAIN_CODES.has(code) || (code >= 50 && code <= 59))) return "train";
  if (codes.some((code) => code >= 90 && code <= 99)) return "walk";
  return "bus";
}
