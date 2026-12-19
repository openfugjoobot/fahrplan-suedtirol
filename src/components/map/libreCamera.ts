import type { Map as MlMap } from "maplibre-gl";
import { parseCoords } from "@/lib/coords";
import type { Box, Insets } from "./fitPadding";
import type { Connection } from "@/domain/connection";
import { applyCameraMove } from "./camera/apply";
import {
  ROUTE_MAX_ZOOM,
  LEG_MAX_ZOOM,
  cameraEasing,
  decisionForPoint,
  decisionForPoints,
} from "./camera/decision";
import {
  centerOf,
  nearestPathIndex,
  zoomForBox,
  type CameraPose,
  type LngLatBox,
} from "./camera/geometry";
import { parsePathToGeoJson } from "./styles/preview/route";

/**
 * Kamera-Bewegungen fuer MapLibre.
 *
 * Die eigentlichen Entscheidungen (ob, wohin, wie) stehen in `camera/` und
 * sind rein und getestet. Diese Datei ist die schmale Schnittstelle fuer die
 * bestehenden Aufrufer und Tests: sie liest den Kartenstand und wendet EINE
 * Bewegung an. Alle Laufzeitpfade gehen ueber den `CameraController`.
 */

export type CameraInsets = Insets;

export { ROUTE_MAX_ZOOM, LEG_MAX_ZOOM, cameraEasing, centerOf, nearestPathIndex, zoomForBox };
export type { LngLatBox };

/** Kartenmasse als `Box`. */
export function boxOf(map: MlMap): Box {
  const canvas = map.getCanvas();
  return { width: canvas.clientWidth, height: canvas.clientHeight };
}

function poseOf(map: MlMap): CameraPose {
  const center = map.getCenter();
  return { center: [center.lng, center.lat], zoom: map.getZoom() };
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

/** Muss nachgezogen werden, wenn sich die Insets geaendert haben? */
const INSET_EPSILON = 2;

export function shouldRefitOnInsets(before: CameraInsets, after: CameraInsets): boolean {
  const differs = (a: number | undefined, b: number | undefined) =>
    Math.abs((b ?? 0) - (a ?? 0)) > INSET_EPSILON;
  return differs(before.top, after.top) || differs(before.bottom, after.bottom) || differs(before.left, after.left);
}

/**
 * Route oder Etappe einpassen — eine Bewegung, mit den Regeln aus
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
    reduced: reducedMotion(),
  });
  applyCameraMove(map, move);
}

/**
 * Fokus auf einen Punkt im sichtbaren Streifen — eine Bewegung.
 * `zoom === null` heisst: Stufe behalten, nur verschieben.
 */
export function focusCamera(
  map: MlMap,
  coords: { lat: number; lon: number },
  zoom: number | null,
  insets: CameraInsets,
  _duration?: number,
): void {
  // `_duration` bleibt in der Signatur, damit alte Aufrufer/ Tests gueltig sind;
  // die Dauer kommt jetzt aus der Entscheidung (Nudge vs. Fahrt).
  void _duration;
  const move = decisionForPoint(poseOf(map), coords, boxOf(map), insets, {
    zoom,
    minZoom: typeof map.getMinZoom === "function" ? map.getMinZoom() : 0,
    maxZoomLimit: typeof map.getMaxZoom === "function" ? map.getMaxZoom() : 22,
    reduced: reducedMotion(),
  });
  applyCameraMove(map, move);
}

/**
 * „Bewegung reduzieren" des Systems. jsdom kennt `matchMedia` nicht — dann
 * gilt `false` (Animation an), wie im Browser ohne gesetzte Praeferenz.
 */
export function reducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
