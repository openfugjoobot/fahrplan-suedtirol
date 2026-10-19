import type { Connection } from "@/domain/connection";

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
  const minutes = connection.duration.replace(/^00:/, "").replace(/^0/, "");

  const parts = [
    `${from} → ${to}`,
    `${connection.depart ?? "–"} – ${connection.arrive ?? "–"} · ${minutes} min`,
  ];
  if (connection.interchange > 0) parts.push(`${connection.interchange}× umsteigen`);
  if (lines) parts.push(lines);
  parts.push("fahrplan·südtirol");

  return parts.join("\n");
}
