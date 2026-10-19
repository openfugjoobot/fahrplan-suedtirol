import { fetchStops } from "@/efa/endpoints/stopFinder";
import type { Stop } from "@/domain/stop";
import { cache, TTL } from "../cache";

export async function findStops(query: string): Promise<Stop[]> {
  const normalized = query.trim();
  if (normalized.length < 3) return [];
  return cache.wrap(`stops:${normalized.toLowerCase()}`, TTL.stops, () => fetchStops(normalized));
}
