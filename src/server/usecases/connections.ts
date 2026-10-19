import { fetchConnectionPage, fetchConnections, type SearchInput } from "@/efa/endpoints/tripRequest";
import type { Connection, ConnectionsResult, Session } from "@/domain/connection";
import { cache, TTL } from "../cache";

/** Search options are part of the key: two filters must not share a result. */
function cacheKey(input: SearchInput): string {
  const options = JSON.stringify(input.options ?? {});
  return `conn:${input.from}:${input.to}:${input.via ?? ""}:${input.date}:${input.time}:${input.arrival}:${options}`;
}

export async function searchConnections(input: SearchInput): Promise<ConnectionsResult> {
  return cache.wrap(cacheKey(input), TTL.connections, () => fetchConnections(input));
}

export async function pageConnections(session: Session, direction: "prev" | "next"): Promise<Connection[]> {
  // Paging must not be cached: the session advances on every call.
  return fetchConnectionPage(session, direction);
}
