import type { Stop } from "@/domain/stop";
import type { IconName } from "./Icon";
import { motIcon, motKind } from "./mot";

/**
 * Symbol je Trefferart: Haltestellen zeigen das Verkehrsmittel, Adressen den
 * Pin, Straßen die Route, POIs den Stern und der Standort die Ortung.
 * Letztere vier stehen nicht nur in der Vorschlagsliste, sondern auch als
 * Favorit auf der Suchkarte und am Ring.
 */
const STOP_KIND_ICONS: Record<NonNullable<Stop["kind"]>, IconName> = {
  stop: "map-pin",
  location: "locate-fixed",
  address: "map-pin",
  street: "route",
  poi: "star",
};

export function stopIcon(stop: Pick<Stop, "kind" | "modes">): IconName {
  const kind = stop.kind ?? "stop";
  return kind === "stop" ? motIcon(motKind(stop.modes)) : STOP_KIND_ICONS[kind];
}
