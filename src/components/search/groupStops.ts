import type { Stop, StopKind } from "@/domain/stop";

/** Reihenfolge der Vorschlagsgruppen: Haltestellen zuerst. */
export const STOP_KIND_ORDER = ["location", "stop", "address", "street", "poi"] as const;

const LABELS: Record<StopKind, string> = {
  location: "Standort",
  stop: "Haltestellen",
  address: "Adressen",
  street: "Straßen",
  poi: "Orte",
};

export interface StopGroup {
  kind: StopKind;
  label: string;
  items: Stop[];
}

/**
 * Gruppiert die EFA-Vorschläge nach Art und sortiert innerhalb jeder Gruppe
 * nach `quality` (höher = besser, so liefert es das EFA). Der Sort ist stabil,
 * gleiche Werte behalten also die Reihenfolge des Servers.
 */
export function groupStops(stops: Stop[]): StopGroup[] {
  return STOP_KIND_ORDER.map((kind) => ({
    kind,
    label: LABELS[kind],
    items: stops
      .filter((stop) => (stop.kind ?? "stop") === kind)
      .map((stop, index) => ({ stop, index, quality: stop.quality ?? 0 }))
      .sort((a, b) => b.quality - a.quality || a.index - b.index)
      .map((entry) => entry.stop),
  })).filter((group) => group.items.length > 0);
}
