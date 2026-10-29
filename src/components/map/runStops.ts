import { parsePathToGeoJson } from "./styles/preview/route";

/** Ein Halt, wie die App ihn aus `stopSeq` liest (`TripStop`). */
interface RunStop {
  id?: string;
  name: string;
  /** WGS84 "lon,lat" — fehlt bei manchen Quellen. */
  coords?: string;
}

export type RunStopRole = "start" | "ours" | "end" | "stop";

/**
 * Koordinate unserer Haltestelle aus der Fahrt — die Abfahrtsliste liefert
 * nicht immer eine ID, die Sequenz dagegen immer Koordinaten.
 */
export function stopCoordsFromRun(
  stops: RunStop[] | null | undefined,
  stopId?: string | null,
): string | null {
  if (!stopId || !stops) return null;
  return stops.find((stop) => stop.id === stopId)?.coords ?? null;
}

export interface RunStopFeature {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: { name: string; role: RunStopRole };
}

/**
 * Alle Halte einer laufenden Fahrt als Kartenpunkte.
 *
 * Warum es das gibt: fuer die Verbindung reichen Start, Ziel und Umstieg —
 * die Zwischenhalte je Etappe tragen im App-Mapper keine Koordinaten. Fuer
 * die laufende Fahrt (Abfahrtsmodus) liefert EFA dagegen in
 * `legs[].stopSeq[].ref.coords` die Koordinaten JEDES Halts (gemessen 29.10.:
 * 11 von 11 Halten mit Koordinaten). Der Weg geht darum ueber `tripRun.stops`,
 * nicht ueber `intermediateStops`.
 *
 * Unsere Haltestelle wird ueber die ID gesucht, sonst ueber die Position
 * (`oursCoords`) — die Abfahrtsliste liefert nicht immer eine ID mit. So
 * bleibt der Punkt, an dem das Fahrzeug steht, auch dann markiert.
 */
export function runStopFeatures(
  stops: RunStop[],
  stopId?: string | null,
  oursCoords?: string | null,
): RunStopFeature[] {
  const usable = stops
    .map((stop) => ({ stop, point: parsePathToGeoJson(stop.coords)[0] }))
    .filter((entry): entry is { stop: RunStop; point: [number, number] } => entry.point != null);
  if (usable.length === 0) return [];

  const oursPoint = parsePathToGeoJson(oursCoords)[0] ?? null;
  const gleicheStelle = (a: [number, number], b: [number, number]) =>
    Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5;

  let oursIndex = -1;
  if (stopId) oursIndex = usable.findIndex((entry) => entry.stop.id === stopId);
  if (oursIndex < 0 && oursPoint) {
    oursIndex = usable.findIndex((entry) => gleicheStelle(entry.point, oursPoint));
  }

  return usable.map((entry, index) => {
    const role: RunStopRole =
      index === oursIndex
        ? "ours"
        : index === 0
          ? "start"
          : index === usable.length - 1
            ? "end"
            : "stop";
    return {
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: entry.point },
      properties: { name: entry.stop.name, role },
    };
  });
}
