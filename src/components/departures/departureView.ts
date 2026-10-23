import type { Departure } from "@/domain/departure";

/**
 * Sortiert nach der Zeit, die der Fahrgast erlebt: erwartete Zeit, sonst
 * Planzeit. Die Planzeit allein würde verspätete Busse nach vorn ziehen.
 */
export function sortDepartures(departures: Departure[]): Departure[] {
  const effective = (d: Departure) => d.realtime ?? d.planned ?? "99:99";
  return [...departures].sort((a, b) => effective(a).localeCompare(effective(b)));
}
