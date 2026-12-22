import type { Locale } from "@/i18n/config";
import type { Departure, DeparturesResult } from "@/domain/departure";
import type { Stop } from "@/domain/stop";

/**
 * Live-Daten der Landing Page.
 *
 * Die Seite fragt dieselbe Route ab wie die Auskunft (`/api/departures`),
 * damit Echtzeit, Zwischenspeicher und Sprachwahl identisch sind. Kein
 * eigener Abrufweg am Server vorbei.
 */

/** Bahnhof Bozen — die Haltestelle, die den Hero traegt. */
export const LANDING_TICKER_STOP_ID = "66000468";

/** So viele Zeilen stehen im Kärtchen, mehr braucht der Hero nicht. */
export const TICKER_LIMIT = 5;

/**
 * Haltestellen der Schnellwahl-Vorschau. Die Namen im Ring kommen aus der
 * Antwort (EFA liefert sie in der Sprache der Abfrage); hier steht nur die
 * Notreserve, falls der Abruf scheitert.
 */
export const RING_DEMO_STOPS: readonly Stop[] = [
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,5,6,7", kind: "stop" },
  { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,5", kind: "stop" },
  { id: "66000998", name: "Bahnhof Brixen", place: "Brixen", modes: "0,5", kind: "stop" },
  { id: "66001194", name: "Bahnhof Bruneck", place: "Bruneck", modes: "0,5", kind: "stop" },
  { id: "66000102", name: "Bahnhof Schlanders", place: "Schlanders", modes: "0,5", kind: "stop" },
];

/** Nach so vielen Millisekunden gilt der Abruf als gescheitert. */
export const ABRUF_TIMEOUT_MS = 8000;

export async function fetchDepartures(
  stopId: string,
  locale: Locale,
  limit = TICKER_LIMIT,
): Promise<DeparturesResult> {
  const url = `/api/departures?stop=${encodeURIComponent(stopId)}&limit=${limit}&locale=${locale}`;
  /*
    Mit Zeitlimit: ohne Signal blieb der erste Bildschirm bei langsamer EFA
    beliebig lange leer und behauptete trotzdem „aktualisiert vor 0 s".
    Ein haengender Abruf wird so zum Fehler und damit zum ehrlichen Fallback.
  */
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(ABRUF_TIMEOUT_MS)
      : undefined;
  const antwort = await fetch(url, signal ? { signal } : undefined);
  if (!antwort.ok) throw new Error(`Abfahrten: HTTP ${antwort.status}`);
  return (await antwort.json()) as DeparturesResult;
}

/**
 * Beispielzeilen, wenn EFA nicht antwortet. Sie sind ausdruecklich als
 * Beispieldaten markiert (`tickerDemo`) — die Seite erfindet keine Echtzeit.
 */
export const DEMO_ROWS: Departure[] = [
  {
    line: "10A",
    product: "Bus",
    destination: "Ritten, Seilbahn",
    planned: "14:32",
    realtime: null,
    punctuality: { kind: "unknown" },
    platform: "B",
    countdownMin: 3,
  },
  {
    line: "131",
    product: "Bus",
    destination: "Meran",
    planned: "14:35",
    realtime: null,
    punctuality: { kind: "unknown" },
    platform: "A",
    countdownMin: 6,
  },
  {
    line: "3B",
    product: "Bus",
    destination: "Haselburg",
    planned: "14:38",
    realtime: null,
    punctuality: { kind: "unknown" },
    platform: "C",
    countdownMin: 9,
  },
];
