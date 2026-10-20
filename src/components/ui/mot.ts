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
 * EFA liefert MOT-Codes als Komma-Liste ("0,5,6"). Der erste Code bestimmt
 * das Icon; Haltestellen sind damit so klassifiziert wie das EFA selbst.
 */
export function motKind(modes: string | undefined): MotKind {
  const raw = String(modes ?? "").split(",")[0]?.trim() ?? "";
  if (raw === "") return "bus";
  const code = Number(raw);
  if (Number.isNaN(code)) return "bus";
  // EFA liefert Einzelcodes (5 Bus, 6 Seilbahn) und in Trip-Requests 10er (11 Fußweg).
  if (code === 0) return "train";
  if (code === 6 || (code >= 40 && code <= 49)) return "cableway";
  if (code === 11 || (code >= 90 && code <= 99)) return "walk";
  if (code === 1 || (code >= 50 && code <= 59)) return "train";
  return "bus";
}
