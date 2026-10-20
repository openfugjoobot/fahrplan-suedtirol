import { fetchStops } from "@/efa/endpoints/stopFinder";
import type { Stop } from "@/domain/stop";
import { cache, TTL } from "../cache";

export async function findStops(query: string): Promise<Stop[]> {
  const normalized = query.trim();
  if (normalized.length < 3) return [];
  // v2: odvSugMacro liefert mehr und anders sortierte Treffer — alter Cache passt nicht.
  return cache.wrap(`stops:v2:${normalized.toLowerCase()}`, TTL.stops, () => fetchStops(normalized));
}
