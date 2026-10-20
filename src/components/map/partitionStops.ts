import type { MapStop } from "./toMapStops";

/** Ein Halt der offenen Verbindung — Start, Umstieg oder Ziel. */
export interface RouteStop {
  id?: string | null;
  coords?: string | null;
}

const COORD_EPSILON = 0.0002; // ~20 m: EFA rundet Koordinaten je Endpoint unterschiedlich.

function coordKey(coords: string): string {
  const [lon, lat] = coords.split(",").map(Number);
  return `${lon.toFixed(3)}:${lat.toFixed(3)}`;
}

function isSamePlace(stop: MapStop, target: RouteStop): boolean {
  if (target.id && target.id === stop.id) return true;
  if (!target.coords) return false;
  const [lon, lat] = target.coords.split(",").map(Number);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return false;
  return Math.abs(stop.lat - lat) <= COORD_EPSILON && Math.abs(stop.lon - lon) <= COORD_EPSILON;
}

export interface StopPartition {
  /** Start, Ziel oder Umstieg einer offenen Verbindung: voll deckend, hervorgehoben. */
  active: MapStop[];
  /** Ohne Auswahl: alles normal sichtbar. */
  normal: MapStop[];
  /** Mit Auswahl: alles Übrige — gedämpft, damit die Verbindung hervorsticht. */
  muted: MapStop[];
}

/**
 * Auswahlregel der Haltestellen-Ebene.
 *
 * Ohne Auswahl (`activeIds` leer und keine Route) gibt es nichts auszugrauen —
 * alle Haltestellen sind normal. Sobald eine Verbindung offen ist, gehören die
 * eigenen Halte (Start/Ziel/Umstieg) zu `active` und werden hervorgehoben; der
 * Rest wird gedämpft. Das passiert in `MapView`/`draw()`: aktive Marker werden
 * zuletzt und deutlich gezeichnet, gedämpfte klein und in der Linienfarbe.
 */
export function partitionStops(
  stops: MapStop[],
  activeIds: Array<string | null | undefined>,
  hasRoute = false,
  routeStops: RouteStop[] = [],
): StopPartition {
  const ids = new Set([
    ...activeIds.filter((id): id is string => Boolean(id)),
    ...routeStops.map((stop) => stop.id).filter((id): id is string => Boolean(id)),
  ]);
  const hasSelection = ids.size > 0 || hasRoute || routeStops.length > 0;

  const active: MapStop[] = [];
  const normal: MapStop[] = [];
  const muted: MapStop[] = [];

  for (const stop of stops) {
    if (ids.has(stop.id) || routeStops.some((target) => isSamePlace(stop, target))) {
      active.push(stop);
    } else if (hasSelection) {
      muted.push(stop);
    } else {
      normal.push(stop);
    }
  }

  return { active, normal, muted };
}
