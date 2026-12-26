import type { Map as MlMap } from "maplibre-gl";
import { parseCoords } from "@/lib/coords";
import type { Box, Insets } from "./fitPadding";
import type { Connection } from "@/domain/connection";
import { applyCameraMove } from "./camera/apply";
import {
  ROUTE_MAX_ZOOM,
  ROUTE_MARGIN,
  LEG_MAX_ZOOM,
  decisionForPoint,
  decisionForPoints,
} from "./camera/decision";
import { centerOf, nearestPathIndex, zoomForBox, type CameraPose, type LngLatBox } from "./camera/geometry";
import { parsePathToGeoJson } from "./styles/preview/route";

/**
 * Kamera-Bewegungen fuer MapLibre.
 * Die eigentlichen Entscheidungen (ob, wohin, wie) stehen in `camera/` und
 * sind rein und getestet. Diese Datei ist die schmale Schnittstelle fuer die
 * bestehenden Aufrufer und Tests: sie liest den Kartenstand und wendet EINE
 * Bewegung an. Alle Laufzeitpfade gehen ueber den `CameraController`.
 * Die Rueckfallebenen (`fitRoute`/`focusCamera` ohne Controller) fahren
 * dieselbe MapLibre-Bewegung wie der Controller — es gibt keinen zweiten Weg.
 */

export type CameraInsets = Insets;

export { ROUTE_MAX_ZOOM, LEG_MAX_ZOOM, ROUTE_MARGIN, centerOf, nearestPathIndex, zoomForBox };
export type { LngLatBox };

/** Kartenmasse als `Box`. */
export function boxOf(map: MlMap): Box {
  const canvas = map.getCanvas();
  return { width: canvas.clientWidth, height: canvas.clientHeight };
}

function poseOf(map: MlMap): CameraPose {
  const center = map.getCenter();
  const bearing = typeof map.getBearing === "function" ? map.getBearing() : 0;
  return { center: [center.lng, center.lat], zoom: map.getZoom(), bearing };
}

/** Alle Punkte einer Verbindung als [lon, lat]. */
export function connectionPoints(connection: Connection | null): Array<[number, number]> {
  if (!connection) return [];
  const points: Array<[number, number]> = [];

  for (const leg of connection.legs ?? []) {
    for (const pair of parsePathToGeoJson(leg.path)) points.push(pair);
    for (const stop of [leg.departure, leg.arrival]) {
      const coords = parseCoords(stop?.coords);
      if (coords) points.push([coords.lon, coords.lat]);
    }
  }
  return points;
}

/** Punkte EINER Etappe (Fokus auf einen Abschnitt). */
export function legPoints(connection: Connection | null, index: number | null): Array<[number, number]> {
  if (!connection || index == null) return [];
  const leg = connection.legs?.[index];
  if (!leg) return [];
  const points = [...parsePathToGeoJson(leg.path)];
  for (const stop of [leg.departure, leg.arrival]) {
    const coords = parseCoords(stop?.coords);
    if (coords) points.push([coords.lon, coords.lat]);
  }
  for (const stop of leg.intermediateStops ?? []) {
    const coords = parseCoords(stop.coords);
    if (coords) points.push([coords.lon, coords.lat]);
  }
  return points;
}

/**
 * Kennzeichen einer Punktfolge: „ist die Strecke wirklich eine andere?".
 * Der Begleiter und das automatische Neuladen liefern alle paar Sekunden neue
 * `Connection`-Objekte mit denselben Koordinaten. Ohne diesen Vergleich passte
 * die Kamera die Strecke bei jedem Poll erneut ein — und zoomte dabei im
 * Hintergrund. Vier Nachkommastellen sind wenige Meter, also derselbe Weg.
 */
export function routeKey(points: ReadonlyArray<readonly [number, number]>): string {
  return points.map(([lon, lat]) => `${lon.toFixed(4)},${lat.toFixed(4)}`).join(";");
}

/** Muss nachgezogen werden, wenn sich die Insets geaendert haben? */
const INSET_EPSILON = 2;

export function shouldRefitOnInsets(before: CameraInsets, after: CameraInsets): boolean {
  const differs = (a: number | undefined, b: number | undefined) =>
    Math.abs((b ?? 0) - (a ?? 0)) > INSET_EPSILON;
  return differs(before.top, after.top) || differs(before.bottom, after.bottom) || differs(before.left, after.left);
}

/**
 * Route oder Etappe einpassen — eine Fahrt, mit den Regeln aus
 * `camera/decision`: nicht bewegen, wenn schon sichtbar; nie grundlos
 * herauszoomen; hinein hoechstens bis `maxZoom`.
 */
export function fitRoute(
  map: MlMap,
  points: Array<[number, number]>,
  insets: CameraInsets,
  maxZoom: number = ROUTE_MAX_ZOOM,
): void {
  if (points.length === 0) return;
  const move = decisionForPoints(poseOf(map), points, boxOf(map), insets, {
    zoomCap: maxZoom,
    minZoom: typeof map.getMinZoom === "function" ? map.getMinZoom() : 0,
    maxZoomLimit: typeof map.getMaxZoom === "function" ? map.getMaxZoom() : 22,
  });
  applyCameraMove(map, move);
}

/**
 * Fokus auf einen Punkt im sichtbaren Streifen — eine Fahrt.
 * `zoom === null` heisst: Stufe behalten, nur verschieben.
 */
export function focusCamera(
  map: MlMap,
  coords: { lat: number; lon: number },
  zoom: number | null,
  insets: CameraInsets,
): void {
  const move = decisionForPoint(poseOf(map), coords, boxOf(map), insets, {
    zoom,
    minZoom: typeof map.getMinZoom === "function" ? map.getMinZoom() : 0,
    maxZoomLimit: typeof map.getMaxZoom === "function" ? map.getMaxZoom() : 22,
  });
  applyCameraMove(map, move);
}
