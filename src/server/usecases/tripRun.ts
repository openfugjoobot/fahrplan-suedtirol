import { fetchTripRun } from "@/efa/endpoints/stopSeqRequest";
import { efaLanguage, type Locale } from "@/i18n/config";
import type { TripRun } from "@/domain/departure";
import { cache, TTL } from "../cache";

/**
 * Ganze Fahrt zu einer Abfahrt. Der Schluessel enthaelt die Fahrtkennung —
 * damit teilen sich alle Aufrufe derselben Fahrt einen Eintrag, und die
 * 30-Sekunden-Aktualisierung der Abfahrten bringt auch neue Verspaetungen
 * im Verlauf.
 */
export async function getTripRun(params: {
  stop: string;
  tripKey: string;
  line: string;
  date?: string;
  time?: string;
  /** Sprache des Aufrufers (EFA kennt de/it). */
  locale?: Locale;
}): Promise<TripRun> {
  const key = `run:${params.locale ?? "en"}:${params.stop}:${params.tripKey}:${params.line}:${params.date ?? "now"}${params.time ?? ""}`;
  return cache.wrap(key, TTL.departures, () =>
    fetchTripRun({ ...params, language: efaLanguage(params.locale ?? "en") }),
  );
}
