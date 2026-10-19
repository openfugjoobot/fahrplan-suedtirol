import { efaGet } from "../client";
import { mapDepartures } from "../mappers/dm";
import type { Wire } from "../wire";
import type { Departure } from "@/domain/departure";

export async function fetchDepartures(stop: string, limit = 25): Promise<{ stop: string | null; departures: Departure[] }> {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const result = await efaGet<unknown>("XML_DM_REQUEST", {
    type_dm: "stop",
    name_dm: stop,
    mode: "direct",
    useAllStops: 1,
    depType: "STOPEVENTS",
    includeCompleteStopSeq: 1,
    calcOneDirection: 1,
    dmLineSelectionAll: 1,
    limit,
    itdDate: `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
    itdTime: `${pad(now.getHours())}${pad(now.getMinutes())}`,
    itdDateTimeDepArr: "dep",
  });
  if (!result.ok) throw result.error;
  const body = result.data as Wire;
  const events = Array.isArray(body?.departureList) ? body.departureList : [];
  return {
    stop: events[0]?.stopName ?? null,
    departures: mapDepartures(result.data),
  };
}
