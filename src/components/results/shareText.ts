import type { Connection } from "@/domain/connection";
import type { Departure } from "@/domain/departure";
import { clockToMinutes } from "@/lib/duration";

/**
 * Fahrzeit in Minuten aus Abfahrt und Ankunft, mit Tageswechsel.
 * Nutzt den Uhr-Parser aus `lib/duration` — hier stand vorher ein zweiter.
 */
function travelMinutes(depart: string | null, arrive: string | null): number | null {
  if (!depart || !arrive) return null;
  const from = clockToMinutes(depart.trim());
  const to = clockToMinutes(arrive.trim());
  if (from == null || to == null) return null;
  let delta = to - from;
  if (delta < 0) delta += 1440;
  return delta;
}

/** Teilbarer Text einer Verbindung — ohne erfundene Pünktlichkeit. */
export function shareText(connection: Connection): string {
  const first = connection.legs[0];
  const last = connection.legs[connection.legs.length - 1];
  const from = first?.departure?.name ?? "–";
  const to = last?.arrival?.name ?? "–";
  const lines = connection.legs
    .filter((leg) => leg.line)
    .map((leg) => leg.line)
    .join(" → ");
  const minutes = travelMinutes(connection.depart, connection.arrive);

  const parts = [
    `${from} → ${to}`,
    `${connection.depart ?? "–"} bis ${connection.arrive ?? "–"}`,
  ];
  if (minutes != null) parts[1] += ` (${minutes} min)`;
  if (connection.interchange > 0) parts.push(`${connection.interchange}× umsteigen`);
  if (lines) parts.push(lines);
  parts.push("fahrplan·südtirol");

  return parts.join("\n");
}

/**
 * Teilbarer Text der nächsten Abfahrten einer Haltestelle — dieselben Daten,
 * die in der Liste stehen (Uhrzeit, Linie, Ziel), ohne erfundene Pünktlichkeit.
 */
export function departuresShareText({
  stopName,
  place,
  departures,
  max = 5,
}: {
  stopName: string;
  place?: string;
  departures: Departure[];
  /** Wie viele Zeilen in den Text — mehr wird in Chats unhandlich. */
  max?: number;
}): string {
  const head = place && !stopName.startsWith(`${place},`) ? `${place}, ${stopName}` : stopName;
  const rows = departures.slice(0, max).map((departure) => {
    const clock = departure.realtime ?? departure.planned ?? "–";
    const line = departure.line || departure.product || "";
    const destination = departure.destination ? ` → ${departure.destination}` : "";
    return `${clock} ${line}${destination}`.trim();
  });
  return [`Abfahrten ab ${head}`, ...rows, "fahrplan·südtirol"].join("\n");
}
