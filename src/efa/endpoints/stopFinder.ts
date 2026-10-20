import { efaGet } from "../client";
import { mapStops } from "../mappers/stopFinder";
import type { Stop } from "@/domain/stop";

/**
 * Vorschläge für Start/Ziel. `odvSugMacro` liefert Haltestellen *und*
 * Adressen, Straßen und POIs — ohne den Schalter kam nur die beste Haltestelle.
 */
export async function fetchStops(query: string): Promise<Stop[]> {
  const result = await efaGet<unknown>("XML_STOPFINDER_REQUEST", {
    type_sf: "any",
    name_sf: query,
    useHouseNumberList: true,
    odvSugMacro: true,
  });
  if (!result.ok) throw result.error;
  return mapStops(result.data);
}
