import { fetchConnections, type SearchInput } from "@/efa/endpoints/tripRequest";
import { efaLanguage, type Locale } from "@/i18n/config";
import type { ConnectionsResult } from "@/domain/connection";
import { cache, TTL } from "../cache";

/** Search options are part of the key: two filters must not share a result. */
function cacheKey(input: SearchInput): string {
  const options = JSON.stringify(input.options ?? {});
  return `conn:${input.language ?? "de"}:${input.from}:${input.to}:${input.via ?? ""}:${input.date}:${input.time}:${input.arrival}:${options}`;
}

export async function searchConnections(input: SearchInput): Promise<ConnectionsResult> {
  return cache.wrap(cacheKey(input), TTL.connections, () => fetchConnections(input));
}
