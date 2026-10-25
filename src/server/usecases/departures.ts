import { fetchDepartures } from "@/efa/endpoints/dmRequest";
import type { DeparturesResult } from "@/domain/departure";
import type { TransportMode } from "@/domain/transportModes";
import { cache, TTL } from "../cache";
import { efaLanguage, type Locale } from "@/i18n/config";

export async function getDepartures(
  stop: string,
  limit = 25,
  options: {
    coord?: string;
    radius?: number;
    arrivals?: boolean;
    modes?: TransportMode[];
    date?: string;
    time?: string;
    /** Sprache des Aufrufers: EFA-Antwort UND Cache-Schluessel. */
    locale?: Locale;
  } = {},
): Promise<DeparturesResult> {
  // Short TTL: the monitor refreshes every 30 s.
  const mode = options.arrivals ? "arr" : "dep";
  // Filter und Zeit gehören in den Cache-Schlüssel, sonst käme nach dem
  // Umschalten die alte Antwort zurück.
  const scope = `${(options.modes ?? []).slice().sort().join(",") || "all"}:${options.date ?? "now"}${options.time ?? ""}:${options.locale ?? "en"}`;
  const key = options.coord
    ? `dm:${mode}:coord:${options.coord}:${options.radius ?? 500}:${limit}:${scope}`
    : `dm:${mode}:${stop}:${limit}:${scope}`;
  return cache.wrap(key, TTL.departures, () =>
    fetchDepartures(stop, limit, { ...options, language: efaLanguage(options.locale ?? "en") }),
  );
}
