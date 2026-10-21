import { efaGet } from "../client";
import { mapDepartures } from "../mappers/dm";
import type { Wire } from "../wire";
import type { Departure } from "@/domain/departure";

export async function fetchDepartures(
  stop: string,
  limit = 25,
  options: { coord?: string; radius?: number; arrivals?: boolean } = {},
): Promise<{ stop: string | null; departures: Departure[] }> {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  // Mit Koordinate: Abfahrten aller Haltestellen im Umkreis (type_dm=coord).
  const byCoord = Boolean(options.coord);
  const coordParam = options.coord ?? "";
  const result = await efaGet<unknown>("XML_DM_REQUEST", {
    type_dm: byCoord ? "coord" : "stop",
    // Prototyp-Format: "lon:lat:WGS84". Der Doppelpunkt zwischen den Zahlen ist
    // wichtig — URLSearchParams kodiert ein Komma zu %2C, damit liefert EFA
    // eine leere Liste ohne Fehlermeldung.
    name_dm: byCoord ? `${coordParam.replace(",", ":")}:WGS84` : stop,
    mode: "direct",
    useAllStops: 1,
    depType: "STOPEVENTS",
    // includeCompleteStopSeq bringt bei Umkreissuchen (type_dm=coord) eine
    // andere Antwortstruktur; dort wird es nicht gebraucht.
    ...(byCoord ? {} : { includeCompleteStopSeq: 1 }),
    calcOneDirection: 1,
    dmLineSelectionAll: 1,
    // Wie im Prototyp: Verkehrsmittel explizit erlauben.
    includedMeans: "checkbox",
    inclMOT_BUS: "true",
    inclMOT_ZUG: "true",
    inclMOT_8: "true",
    limit,
    itdDate: `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
    itdTime: `${pad(now.getHours())}${pad(now.getMinutes())}`,
    // "arr": Ankünfte statt Abfahrten (nur Start gewählt, Ankunft aktiv).
    itdDateTimeDepArr: options.arrivals ? "arr" : "dep",
  });
  if (!result.ok) throw result.error;
  const body = result.data as Wire;
  const events = Array.isArray(body?.departureList) ? body.departureList : [];
  return {
    stop: events[0]?.stopName ?? null,
    departures: mapDepartures(result.data),
  };
}
