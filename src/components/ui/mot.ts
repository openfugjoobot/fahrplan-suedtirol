import type { IconName } from "./Icon";
import type { MotKind } from "@/domain/motKind";

/*
  Die reine Zuordnung der EFA-Codes liegt in `domain/motKind.ts`, damit auch
  das Fahrtenbuch (Domain) Verkehrsmittel erkennen kann, ohne UI zu kennen.
*/
export {
  motKind,
  motKindForLeg,
  motKindFromCode,
  motKindFromModeType,
  motKinds,
  type MotKind,
} from "@/domain/motKind";

const ICONS: Record<MotKind, IconName> = {
  train: "train-front",
  bus: "bus",
  replacement: "bus",
  cableway: "cable-car",
  walk: "footprints",
};

/** Token-Farbe je Gattung (siehe styles/tokens.css). */
const COLORS: Record<MotKind, string> = {
  train: "var(--line-train)",
  bus: "var(--line-bus)",
  replacement: "var(--line-replacement)",
  cableway: "var(--line-cable)",
  walk: "var(--line-walk)",
};

export function motIcon(kind: MotKind): IconName {
  return ICONS[kind];
}

export function motColor(kind: MotKind): string {
  return COLORS[kind];
}
