import type { Departure } from "@/domain/departure";

/** EFA names long-distance trains "R 17149 Treno regionale"; show the number. */
export function shortLine(line: string): string {
  const match = /^([A-Z]{0,3}\s?\d+[A-Z]?)/.exec(line);
  return (match ? match[1] : line).trim() || "—";
}

/**
 * Sortiert nach der Zeit, die der Fahrgast erlebt: erwartete Zeit, sonst
 * Planzeit. Die Planzeit allein würde verspätete Busse nach vorn ziehen.
 */
export function sortDepartures(departures: Departure[]): Departure[] {
  const effective = (d: Departure) => d.realtime ?? d.planned ?? "99:99";
  return [...departures].sort((a, b) => effective(a).localeCompare(effective(b)));
}
