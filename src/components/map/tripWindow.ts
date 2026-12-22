import type { TripRun } from "@/domain/departure";
import { nearestPathIndex } from "./camera/geometry";
import { parsePathToGeoJson } from "./styles/preview/route";

/**
 * Sichtfenster fuer eine Abfahrt: statt der ganzen Linie (bis ans Ende der
 * Provinz) nur der Abschnitt, der fuer die Fahrt zaehlt — zwei Halte davor
 * (damit man sieht, wo das Fahrzeug herkommt) und fuenf danach.
 */
export const TRIP_WINDOW_BEFORE = 2;
export const TRIP_WINDOW_AFTER = 5;

function firstCoord(coords?: string): [number, number] | null {
  const pair = parsePathToGeoJson(coords)[0];
  return pair ?? null;
}

export function tripRunWindowPoints(
  run: TripRun | null | undefined,
  stopId: string | null | undefined,
): Array<[number, number]> {
  if (!run) return [];
  const path = parsePathToGeoJson(run.path);
  const stops = run.stops ?? [];
  const stopPoints = stops
    .map((stop) => firstCoord(stop.coords))
    .filter((point): point is [number, number] => point != null);

  if (stops.length === 0 || stopPoints.length === 0) return path;

  const idx = stopId ? stops.findIndex((stop) => stop.id === stopId) : -1;
  if (idx < 0) {
    // Kein passender Halt bekannt: lieber die ganze Fahrt zeigen als den
    // falschen Abschnitt.
    return [...path, ...stopPoints];
  }

  const from = Math.max(0, idx - TRIP_WINDOW_BEFORE);
  const to = Math.min(stops.length - 1, idx + TRIP_WINDOW_AFTER);
  const windowStops = stops.slice(from, to + 1);
  const windowPoints = windowStops
    .map((stop) => firstCoord(stop.coords))
    .filter((point): point is [number, number] => point != null);

  if (path.length <= 1) return windowPoints;

  const first = windowPoints[0];
  const last = windowPoints[windowPoints.length - 1];
  // `length > 1` oben garantiert beide Enden.
  if (!first || !last) return windowPoints;
  const startIdx = nearestPathIndex(
    path.map(([lon, lat]) => [lat, lon] as [number, number]),
    { lat: first[1], lon: first[0] },
  );
  const endIdx = nearestPathIndex(
    path.map(([lon, lat]) => [lat, lon] as [number, number]),
    { lat: last[1], lon: last[0] },
  );
  const low = Math.min(startIdx, endIdx);
  const high = Math.max(startIdx, endIdx);
  const slice = path.slice(low, high + 1);

  return slice.length > 0 ? [...slice, ...windowPoints] : windowPoints;
}
