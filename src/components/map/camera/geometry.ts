import type { Box } from "../fitPadding";

/**
 * Reine Kartenmathematik fuer die Kamera — ohne MapLibre-Objekt, damit
 * Entscheidungen (fliegen? wohin? wie lange?) ohne WebGL testbar sind.
 */

/** Weltbreite in Pixeln auf Stufe 0 (MapLibre-Standardkugeleinteilung). */
export const WORLD_PX_Z0 = 512;
export const MAX_MERCATOR_LAT = 85.05112878;

export const mercY = (lat: number) => {
  const clamped = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  return (1 - Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360)) / Math.PI) / 2;
};

export const mercLat = (y: number) => {
  const clamped = Math.max(0, Math.min(1, y));
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * clamped))) * 180) / Math.PI;
};

/** Geografische Ausdehnung, wie sie `LngLatBounds` liefert. */
export interface LngLatBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/**
 * Kamerastand: Mittelpunkt, Zoomstufe und Kartenkurs.
 * `bearing` (Grad, 0 = Norden oben) gehoert dazu, weil eine gedrehte Karte
 * Bildschirm- und Weltrichtung vertauscht: Ein Versatz von 20 px nach rechts
 * ist bei 90° Kurs ein Versatz nach Sueden.
 */
export interface CameraPose {
  center: [number, number];
  zoom: number;
  bearing?: number;
}

/**
 * Bildschirmversatz `(dx, dy)` um `deg` drehen — positiv im Uhrzeigersinn auf
 * dem Schirm (Bildschirmkoordinaten: x nach rechts, y nach unten).
 *
 * Mit `deg = bearing` wird daraus die Richtung in der Karte, mit
 * `deg = -bearing` die Richtung auf dem Schirm.
 */
export function rotateOffset(dx: number, dy: number, deg: number): { dx: number; dy: number } {
  if (!deg) return { dx, dy };
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { dx: dx * cos - dy * sin, dy: dx * sin + dy * cos };
}

export function boundsOf(points: ReadonlyArray<readonly [number, number]>): LngLatBox | null {
  if (points.length === 0) return null;
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const [lon, lat] of points) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    if (lon < west) west = lon;
    if (lon > east) east = lon;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  if (!Number.isFinite(west) || !Number.isFinite(east)) return null;
  return { west, south, east, north };
}

/**
 * Zoomstufe, bei der `bounds` in das Pixel-Rechteck passt.
 * Warum nicht `map.fitBounds`: in der gebauten App lag das
 * Ziel bei z5.97, der Stil setzt aber `minZoom` 13. `fitBounds` quittiert ein
 * Ziel ausserhalb des erlaubten Bereichs still — kein Fehler, keine Warnung,
 * die Kamera bleibt stehen. Deshalb rechnen wir die Stufe selbst und klemmen
 * sie offen auf `[minZoom, maxZoom]`.
 */
export function zoomForBox(
  bounds: LngLatBox,
  box: Box,
  maxZoom: number = Infinity,
  minZoom: number = 0,
): number {
  const dLng = Math.max(1e-6, Math.abs(bounds.east - bounds.west));
  const dY = Math.max(1e-9, Math.abs(mercY(bounds.south) - mercY(bounds.north)));

  const fitX = (box.width * 360) / (dLng * WORLD_PX_Z0);
  const fitY = box.height / (dY * WORLD_PX_Z0);
  const raw = Math.log2(Math.max(1e-9, Math.min(fitX, fitY)));

  return Math.min(maxZoom, Math.max(minZoom, raw));
}

/** Mittelpunkt einer Ausdehnung. */
export function centerOf(bounds: LngLatBox): [number, number] {
  const lat = (bounds.north + bounds.south) / 2;
  const lng =
    Math.abs(bounds.east - bounds.west) > 180
      ? ((((bounds.east + bounds.west) / 2 + 180) % 360) + 360) % 360 - 180
      : (bounds.east + bounds.west) / 2;
  return [lng, lat];
}

/** Ein LngLat-Paar an der Kartenposition `pose` in Canvas-Pixel umrechnen. */
export function projectPixel(
  lng: number,
  lat: number,
  pose: CameraPose,
  box: Box,
): { x: number; y: number } {
  const world = WORLD_PX_Z0 * Math.pow(2, pose.zoom);
  const wx = ((lng - pose.center[0]) / 360) * world;
  const wy = (mercY(lat) - mercY(pose.center[1])) * world;
  /*
    Auf einer gedrehten Karte zeigt die Richtung „rechts auf dem Schirm" nicht
    nach Osten, sondern um den Kurs gedreht. Ohne diese Drehung sitzt der
    eigene Punkt nach dem Drehen scheinbar richtig, obwohl er es nicht ist.
  */
  const { dx, dy } = rotateOffset(wx, wy, -(pose.bearing ?? 0));
  return { x: box.width / 2 + dx, y: box.height / 2 + dy };
}

/**
 * Index des naechsten Spurpunkts zu einer Koordinate.
 * Reine Rechnung, keine Karten-API. `points` sind [lat, lon] (historisch aus
 * der frueheren Kartenfassung so uebernommen).
 */
export function nearestPathIndex(
  points: Array<[number, number]>,
  coords: { lat: number; lon: number },
): number {
  let bester = 0;
  let besterAbstand = Infinity;
  for (let index = 0; index < points.length; index += 1) {
    const punkt = points[index];
    if (!punkt) continue;
    const dLat = punkt[0] - coords.lat;
    const dLon = punkt[1] - coords.lon;
    const abstand = dLat * dLat + dLon * dLon;
    if (abstand < besterAbstand) {
      besterAbstand = abstand;
      bester = index;
    }
  }
  return bester;
}
