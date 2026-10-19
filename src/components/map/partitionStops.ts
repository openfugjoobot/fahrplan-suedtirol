import type { MapStop } from "./toMapStops";

/**
 * Auswahlregel für die Haltestellen-Ebene: aktive Haltestellen (Start, Ziel,
 * Umstiege einer offenen Verbindung) bleiben voll deckend, alle anderen
 * werden ausgegraut.
 */
export function partitionStops(
  stops: MapStop[],
  activeIds: Array<string | null | undefined>,
): { active: MapStop[]; dimmed: MapStop[] } {
  const ids = new Set(activeIds.filter((id): id is string => Boolean(id)));
  const active: MapStop[] = [];
  const dimmed: MapStop[] = [];

  for (const stop of stops) {
    if (ids.has(stop.id)) active.push(stop);
    else dimmed.push(stop);
  }

  return { active, dimmed };
}
