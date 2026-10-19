import type { Connection } from "@/domain/connection";

/** Fahrzeit in Minuten aus Abfahrt und Ankunft, mit Tageswechsel. */
function travelMinutes(depart: string | null, arrive: string | null): number | null {
  const toMin = (clock: string | null) => {
    if (!clock) return null;
    const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const a = toMin(depart);
  const b = toMin(arrive);
  if (a == null || b == null) return null;
  let delta = b - a;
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
    `${connection.depart ?? "–"} – ${connection.arrive ?? "–"}`,
  ];
  if (minutes != null) parts[1] += ` (${minutes} min)`;
  if (connection.interchange > 0) parts.push(`${connection.interchange}× umsteigen`);
  if (lines) parts.push(lines);
  parts.push("fahrplan·südtirol");

  return parts.join("\n");
}
