import type { Departure } from "@/domain/departure";
import { derivePunctuality } from "@/domain/punctuality";
import { arr, asWire, num, str } from "../wire";

/** DM entries carry {hour, minute} objects, not clock strings. */
function clock(dt: unknown): string | null {
  const value = asWire(dt);
  const time = str(value.time);
  if (/^\d{1,2}:\d{2}$/.test(time)) return time;
  const hour = num(value.hour);
  const minute = num(value.minute);
  if (hour == null || minute == null) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * Departures keep the real time in the sibling field `realDateTime`.
 * Reading `dateTime.rtTime` here silently loses every delay — covered by the
 * fixture test.
 */
export function mapDepartures(payload: unknown): Departure[] {
  const body = asWire(payload);
  return arr(body.departureList)
    .map(asWire)
    .map((entry) => {
      const planned = clock(entry.dateTime);
      const realtime = clock(entry.realDateTime);
      // "1"/"0" direkt am Eintrag: ob EFA für diese Fahrt eine Prognose hat.
      const monitored = str(entry.monitored).trim() || null;
      const line = asWire(entry.servingLine);
      // Umkreissuche liefert x/y (lon/lat) direkt am Eintrag; stopID ist eine ID.
      const x = str(entry.x).trim();
      const y = str(entry.y).trim();
      return {
        stopName: str(entry.stopName).trim() || undefined,
        stopCoords: x && y ? `${x},${y}` : undefined,
        line: str(line.number).trim(),
        product: str(line.product).trim(),
        mot: str(line.motType).trim() || undefined,
        destination: str(line.direction || line.destination).trim(),
        planned,
        realtime,
        punctuality: derivePunctuality(planned, realtime, null, monitored),
        /*
          Nur `platformName` ist der Steig („A", „1A", „2"). `platform` ist
          eine interne Bauwerksnummer („5023") und für Fahrgäste wertlos —
          steht `platformName` leer, gibt es keinen Steig zu zeigen.
        */
        platform: str(entry.platformName).trim() || null,
        countdownMin: num(entry.countdown),
      };
    })
    .filter((departure) => departure.line || departure.destination);
}
