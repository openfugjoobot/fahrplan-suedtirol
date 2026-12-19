import type { Stop } from "@/domain/stop";
import type { IconName } from "./Icon";
import { motIcon, motKind } from "./mot";

/**
 * Symbol je Trefferart: Haltestellen zeigen das Verkehrsmittel, Adressen das
 * Haus, Straßen das Straßenschild, POIs den Stern und der Standort die Ortung.
 * Letztere vier stehen nicht nur in der Vorschlagsliste, sondern auch als
 * Favorit auf der Suchkarte und am Ring.
 */
const STOP_KIND_ICONS: Record<NonNullable<Stop["kind"]>, IconName> = {
  stop: "map-pin",
  location: "locate-fixed",
  address: "house",
  street: "signpost",
  poi: "star",
};

/**
 * Aeltere Favoriten im Speicher tragen keinen `kind`. Bei EFA-Adressen und
 * -Strassen steckt er aber in der ID (`streetID:<strasse>:<hausnr>:…`):
 * eine Hausnummer im dritten Feld heisst Adresse, ein leeres Feld Strasse.
 * Ohne diese Rueckfallebene fielen solche Eintraege auf das Haltestellen-
 * Symbol (Bus) zurueck, obwohl sie Adressen sind (gemeldet 19.12.).
 */
function kindOf(
  stop: Pick<Stop, "kind" | "modes"> & Partial<Pick<Stop, "id" | "name">>,
): NonNullable<Stop["kind"]> {
  const id = stop.id ?? "";
  if ((!stop.kind || stop.kind === "stop") && id.startsWith("streetID:")) {
    const parts = id.split(":");
    return parts[2] ? "address" : "street";
  }
  return stop.kind ?? "stop";
}

export function stopIcon(
  stop: Pick<Stop, "kind" | "modes"> & Partial<Pick<Stop, "id" | "name">>,
): IconName {
  const kind = kindOf(stop);
  return kind === "stop" ? motIcon(motKind(stop.modes)) : STOP_KIND_ICONS[kind];
}
