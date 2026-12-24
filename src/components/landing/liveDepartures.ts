import type { Locale } from "@/i18n/config";
import type { Departure, DeparturesResult } from "@/domain/departure";
import type { Stop } from "@/domain/stop";

/**
 * Live-Daten der Landing Page.
 *
 * Die Seite fragt dieselben Routen ab wie die Auskunft (`/api/departures`),
 * damit Echtzeit, Zwischenspeicher und Sprachwahl identisch sind. Kein
 * eigener Abrufweg am Server vorbei.
 */

/** Mittelpunkt des Beispielraums „In der Nähe" (Bahnhof Bozen). */
export const LANDING_NEARBY_COORD = "11.358386,46.496637";
/*
  Die Landing Page fragt keinen Standort ab. Der Radius ist der der App beim
  Start; der Kopf der Tafel sagt, dass Bozen nur der Beispielraum ist.
*/
export const LANDING_NEARBY_RADIUS = 500;
/** So viele Zeilen holt die Tafel; NearbyDepartures gruppiert sie nach Halt. */
export const LANDING_NEARBY_LIMIT = 12;

/** So viele Zeilen stehen im Kärtchen, mehr braucht der Hero nicht. */
export const TICKER_LIMIT = 5;

/**
 * Halte der Schnellwahl-Vorschau. Die Namen im Ring kommen aus der Antwort
 * (EFA liefert sie in der Sprache der Abfrage); hier steht die Notreserve,
 * falls der Abruf scheitert. `modes` und `kind` tragen das richtige Symbol:
 * Waltherplatz Bus, Drususallee Straße, Therme Bus, Brixen Bahnhof Zug,
 * Rittner Seilbahn Seilbahn.
 */
export const RING_DEMO_STOPS: readonly Stop[] = [
  {
    id: "66002084",
    name: "Waltherplatz",
    place: "Bozen",
    coords: "11.354139,46.497877",
    modes: "5",
    kind: "stop",
  },
  {
    id: "streetID:1::22021008:-1:Drususallee:Bozen:Drususallee::Drususallee: 39100:ANY:DIVA_STREET:678149:348505:APBV:apb:0",
    name: "Drususallee",
    place: "Bozen",
    coords: "11.321461,46.493460",
    kind: "street",
  },
  {
    id: "66000221",
    name: "Therme",
    place: "Meran",
    coords: "11.159114,46.668546",
    modes: "5,6,7,11",
    kind: "stop",
  },
  {
    id: "66000998",
    name: "Bahnhof Brixen",
    place: "Brixen",
    coords: "11.650012,46.709991",
    modes: "0,5,6,7,11,17",
    kind: "stop",
  },
  {
    id: "66002083",
    name: "Rittner Seilbahn",
    place: "Bozen",
    coords: "11.364174,46.499974",
    modes: "5,6,7,8,17",
    kind: "stop",
  },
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
 * Abfahrten aller Halte im Umkreis — dieselbe Route wie „In der Nähe" in der
 * App (`coord` statt `stop`). Die Antwort trägt je Zeile `stopName`,
 * `distanceMeters` und `walkMinutes`; `NearbyDepartures` gruppiert danach.
 */
export async function fetchNearbyDepartures(
  coord: string,
  radius: number,
  locale: Locale,
  limit = LANDING_NEARBY_LIMIT,
): Promise<DeparturesResult> {
  const url =
    `/api/departures?coord=${encodeURIComponent(coord)}` +
    `&radius=${radius}&limit=${limit}&locale=${locale}`;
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

/**
 * Beispielzeilen für „In der Nähe", wenn EFA nicht antwortet. Drei Halte mit
 * Entfernung und Gehminuten, damit die Gruppenköpfe der App-Liste sichtbar
 * bleiben; die Tafel markiert sie als Beispieldaten.
 */
export const DEMO_NEARBY_ROWS: Departure[] = [
  {
    stopName: "Bozen, Bahnhof Bozen",
    stopId: "66000468",
    distanceMeters: 15,
    walkMinutes: 1,
    line: "201",
    product: "Bus",
    destination: "Lana - Meran",
    planned: "14:30",
    realtime: null,
    punctuality: { kind: "unknown" },
    platform: "C",
    countdownMin: 2,
  },
  {
    stopName: "Bozen, Busbahnhof",
    stopId: "66002958",
    distanceMeters: 268,
    walkMinutes: 3,
    line: "150",
    product: "Bus",
    destination: "Meran",
    planned: "14:35",
    realtime: null,
    punctuality: { kind: "unknown" },
    platform: "A",
    countdownMin: 7,
  },
  {
    stopName: "Bozen, Südtiroler Straße",
    stopId: "66000163",
    distanceMeters: 301,
    walkMinutes: 4,
    line: "12",
    product: "Bus",
    destination: "Ritten, Seilbahn",
    planned: "14:40",
    realtime: null,
    punctuality: { kind: "unknown" },
    platform: "B",
    countdownMin: 12,
  },
  {
    stopName: "Bozen, Waltherplatz",
    stopId: "66002084",
    distanceMeters: 358,
    walkMinutes: 5,
    line: "110",
    product: "Bus",
    destination: "Branzoll Raif",
    planned: "14:45",
    realtime: null,
    punctuality: { kind: "unknown" },
    platform: "A",
    countdownMin: 17,
  },
];
