import type { Departure } from "@/domain/departure";
import { clockToMinutes } from "@/lib/duration";

/**
 * Die nächsten N Abfahrten ab einem Zeitpunkt — Grundlage für die kleinen
 * Popovers auf der Karte.
 *
 * Verglichen wird mit der Echtzeit, wenn es eine gibt (sonst mit der
 * Planzeit): eine um 3 Minuten verspätete Fahrt um 10:15 ist um 10:16 noch
 * nicht weg.
 */
export function nextDepartures(
  departures: Departure[],
  after: string,
  count: number,
): Departure[] {
  const limit = clockToMinutes(after);
  if (limit == null) return departures.slice(0, count);

  return departures
    .map((departure) => ({
      departure,
      at: clockToMinutes(departure.realtime ?? departure.planned ?? ""),
    }))
    .filter(
      (entry): entry is { departure: Departure; at: number } =>
        entry.at != null &&
        // Nach Mitternacht: 00:10 liegt „hinter“ 23:50.
        (entry.at >= limit || entry.at + 1440 >= limit),
    )
    .sort((a, b) => a.at - b.at)
    .slice(0, count)
    .map((entry) => entry.departure);
}
