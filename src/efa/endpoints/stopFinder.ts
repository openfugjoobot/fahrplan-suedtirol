import { efaGet } from "../client";
import type { EfaLanguage } from "@/i18n/config";
import { mapStops } from "../mappers/stopFinder";
import type { Stop } from "@/domain/stop";

/**
 * Vorschläge für Start/Ziel. `odvSugMacro` liefert Haltestellen *und*
 * Adressen, Straßen und POIs — ohne den Schalter kam nur die beste Haltestelle.
 */
export async function fetchStops(query: string, language: EfaLanguage = "de"): Promise<Stop[]> {
  const result = await efaGet<unknown>("XML_STOPFINDER_REQUEST", {
    language,
    type_sf: "any",
    name_sf: query,
    useHouseNumberList: true,
    odvSugMacro: true,
  });
  if (!result.ok) throw result.error;
  return mapStops(result.data);
}
