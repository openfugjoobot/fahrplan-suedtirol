import { fetchDepartures } from "@/efa/endpoints/dmRequest";
import type { DeparturesResult } from "@/domain/departure";
import { cache, TTL } from "../cache";

export async function getDepartures(stop: string, limit = 25): Promise<DeparturesResult> {
  // Short TTL: the monitor refreshes every 30 s.
  return cache.wrap(`dm:${stop}:${limit}`, TTL.departures, () => fetchDepartures(stop, limit));
}
