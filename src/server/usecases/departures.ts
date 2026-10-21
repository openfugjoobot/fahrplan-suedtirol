import { fetchDepartures } from "@/efa/endpoints/dmRequest";
import type { DeparturesResult } from "@/domain/departure";
import { cache, TTL } from "../cache";

export async function getDepartures(
  stop: string,
  limit = 25,
  options: { coord?: string; radius?: number; arrivals?: boolean } = {},
): Promise<DeparturesResult> {
  // Short TTL: the monitor refreshes every 30 s.
  const mode = options.arrivals ? "arr" : "dep";
  const key = options.coord
    ? `dm:${mode}:coord:${options.coord}:${options.radius ?? 500}:${limit}`
    : `dm:${mode}:${stop}:${limit}`;
  return cache.wrap(key, TTL.departures, () => fetchDepartures(stop, limit, options));
}
