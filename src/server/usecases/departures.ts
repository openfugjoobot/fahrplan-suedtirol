import { COORD_UPSTREAM_LIMIT, fetchDepartures } from "@/efa/endpoints/dmRequest";
import type { DeparturesResult } from "@/domain/departure";
import type { TransportMode } from "@/domain/transportModes";
import { cache, TTL } from "../cache";
import { efaLanguage, type Locale } from "@/i18n/config";

export async function getDepartures(
  stop: string,
  limit = 25,
  options: {
    coord?: string;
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
  /*
    Koordinaten: EFA fragt immer mit derselben hohen Grenze (siehe
    `COORD_UPSTREAM_LIMIT`), deshalb trägt der Schlüssel diese Grenze statt
    des Wunschwerts — App (60) und Landing Page (12) teilen sich einen
    Eintrag. Eine Haltestelle behält den Wunschwert im Schlüssel.
  */
  const key = options.coord
    ? `dm:${mode}:coord:${options.coord}:${COORD_UPSTREAM_LIMIT}:${scope}`
    : `dm:${mode}:${stop}:${limit}:${scope}`;
  const result = await cache.wrap(key, TTL.departures, () =>
    fetchDepartures(stop, limit, { ...options, language: efaLanguage(options.locale ?? "en") }),
  );
  // Ausserhalb des Caches kürzen, damit der Eintrag für alle Limits gilt.
  return options.coord
    ? { ...result, departures: result.departures.slice(0, Math.max(1, Math.trunc(limit))) }
    : result;
}
