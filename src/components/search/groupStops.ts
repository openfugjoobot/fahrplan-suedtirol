import type { Stop, StopKind } from "@/domain/stop";
import type { MessageKey } from "@/i18n/messages";

/** Reihenfolge der Vorschlagsgruppen: Haltestellen zuerst. */
export const STOP_KIND_ORDER = ["location", "stop", "address", "street", "poi"] as const;

/**
 * EFA trennt `street` und `address`. In der Vorschlagsliste standen Hausnummern
 * dadurch unter „Straßen" (gesehen 12.12.). Für die Suche ist beides dasselbe:
 * eine Adresse. Beide Arten landen deshalb in EINER Gruppe „Adressen" — sonst
 * gäbe es zwei gleich beschriftete Blöcke.
 */
function groupOf(kind: StopKind): StopKind {
  return kind === "street" ? "address" : kind;
}

const LABELS: Record<StopKind, MessageKey> = {
  location: "search.groupLocation",
  stop: "search.groupStop",
  address: "search.groupAddress",
  street: "search.groupStreet",
  poi: "search.groupPlace",
};

export interface StopGroup {
  kind: StopKind;
  /** Katalog-Schluessel — uebersetzt wird erst in der Ansicht. */
  label: MessageKey;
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
      .filter((stop) => groupOf(stop.kind ?? "stop") === kind)
      /*
        Doppelte Haltestellen ausblenden. EFA liefert denselben Halt
        gelegentlich zweimal (gemessen 07.12.: `66000301` doppelt in einer
        Gruppe); React warnte „Encountered two children with the same key",
        und in der Liste konnte eine Zeile fehlen. Gleiche `id` = gleicher
        Halt, auch wenn `name`/`place` minimal abweichen.
      */
      .filter((stop, index, alle) => alle.findIndex((anderer) => anderer.id === stop.id) === index)
      .map((stop, index) => ({ stop, index, quality: stop.quality ?? 0 }))
      .sort((a, b) => b.quality - a.quality || a.index - b.index)
      .map((entry) => entry.stop),
  })).filter((group) => group.items.length > 0);
}
