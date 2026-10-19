import type { MapStop } from "./toMapStops";

export interface StopPartition {
  /** Start, Ziel oder Umstieg einer offenen Verbindung: voll deckend. */
  active: MapStop[];
  /** Ohne aktive Auswahl: alles normal sichtbar. */
  normal: MapStop[];
  /** Mit aktiver Auswahl: alles Übrige, ausgegraut. */
  muted: MapStop[];
}

/**
 * Auswahlregel der Haltestellen-Ebene.
 *
 * Ohne Auswahl (`activeIds` leer und keine Route) gibt es nichts auszugrauen —
 * alle Haltestellen sind normal. Erst wenn eine Auswahl existiert, wird der
 * Rest gedämpft.
 */
export function partitionStops(
  stops: MapStop[],
  activeIds: Array<string | null | undefined>,
  hasRoute = false,
): StopPartition {
  const ids = new Set(activeIds.filter((id): id is string => Boolean(id)));
  const hasSelection = ids.size > 0 || hasRoute;

  const active: MapStop[] = [];
  const normal: MapStop[] = [];
  const muted: MapStop[] = [];

  for (const stop of stops) {
    if (ids.has(stop.id)) {
      active.push(stop);
    } else if (hasSelection) {
      muted.push(stop);
    } else {
      normal.push(stop);
    }
  }

  return { active, normal, muted };
}
