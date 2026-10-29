import * as ml from "maplibre-gl";
import type { Map as MlMap } from "maplibre-gl";
import { parseCoords } from "@/lib/coords";
import { fitPadding, focusX, type Box } from "./fitPadding";
import { LEG_MAX_ZOOM, ROUTE_MAX_ZOOM, reducedMotion } from "./strip";
import { parsePathToGeoJson } from "./styles/preview/route";
import type { Connection } from "@/domain/connection";

/**
 * Kamera-Bewegungen fuer MapLibre.
 *
 * Die Rechnung selbst steht in `fitPadding` und `strip` und ist dort schon
 * getestet — hier wird sie nur auf MapLibre-Objekte uebersetzt statt noch
 * einmal geschrieben. Genau diese Doppelung (zwei verschiedene Randformeln)
 * hatte in der Leaflet-Variante dazu gefuehrt, dass die Route am Sheet klebte.
 */

/** Kartenmasse als `Box` — dieselbe Form, die `fitPadding` erwartet. */
export function boxOf(map: MlMap): Box {
  const canvas = map.getCanvas();
  return { width: canvas.clientWidth, height: canvas.clientHeight };
}

/** Alle Punkte einer Verbindung als [lon, lat] (fuer `LngLatBounds`). */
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

export interface CameraInsets {
  left?: number;
  top?: number;
  bottom?: number;
}

/**
 * Route (oder Etappe) einpassen — im SICHTBAREN Streifen, nicht in der
 * Kartenmitte.
 *
 * MapLibre kann wie Leaflet asymmetrische Raender (`padding`), deshalb wird
 * hier nicht gerechnet, sondern `fitPadding` gefragt und das Ergebnis
 * uebergeben. `maxZoom` begrenzt den Zoom bei kurzen Strecken: ohne Grenze
 * fuhr `fitBounds` bei einer Stadtfahrt bis z17 und die Route fuellte den
 * Bildschirm.
 */
export function fitRoute(
  map: MlMap,
  points: Array<[number, number]>,
  insets: CameraInsets,
  maxZoom: number = ROUTE_MAX_ZOOM,
): void {
  if (points.length === 0) return;

  const box = boxOf(map);
  const padding = fitPadding(box, insets);

  if (points.length === 1) {
    flyToPoint(map, { lon: points[0][0], lat: points[0][1] }, maxZoom, padding.strip, focusX(box, insets.left ?? 0));
    return;
  }

  // `LngLatBounds` direkt aus dem Paket: die Klasse nimmt [lon, lat]-Paare.
  const bounds = new ml.LngLatBounds();
  for (const point of points) bounds.extend(point);

  /*
    MapLibre-Raender sind Objektwerte in Pixeln: links/rechts/oben/unten.
    `fitPadding` liefert die Leaflet-Form (topLeft/bottomRight) — hier wird
    sie umgesetzt, damit beide Karten dieselbe Geometrie zeigen.

    Achtung, die Naemlichkeiten der Form: `topLeft[0]` ist der Rand LINKS,
    `bottomRight[0]` ist der Rand RECHTS (in `fitPadding` steht dort PAD_X,
    nicht die Breite links). Wer `bottomRight[0]` als `left` einsetzt, bekommt
    eine Route, die rechts am Bildrand klebt — genau das war am 29.10. in der
    gebauten App zu sehen (Bozen unten mittig, Meran ausserhalb des Bildes).
  */
  const options = {
    padding: {
      left: padding.topLeft[0],
      top: padding.topLeft[1],
      right: padding.bottomRight[0],
      bottom: padding.bottomRight[1],
    },
    maxZoom,
    duration: reducedMotion() ? 0 : 750,
    essential: true,
  };

  if (reducedMotion()) map.fitBounds(bounds, { ...options, duration: 0 });
  else map.fitBounds(bounds, options);
}

/**
 * Fokusflug auf einen Punkt im sichtbaren Streifen.
 *
 * Wie in der Leaflet-Variante: `easeTo` mit `padding` statt `setView` plus
 * `panBy` — zwei Spruenge waeren sichtbar ruckelig.
 */
export function flyToPoint(
  map: MlMap,
  coords: { lat: number; lon: number },
  zoom: number | null,
  strip: { top: number; bottom: number },
  targetX: number,
): void {
  const box = boxOf(map);
  const targetY = strip.top + (strip.bottom - strip.top) / 2;

  /*
    MapLibre kennt kein `project` auf Ziel-Zoom mit anschliessendem
    `unproject` wie Leaflet in derselben Form. Der Weg ueber den aktuellen
    Zoom und eine Korrektur des Versatzes ist hier ausreichend: der Punkt
    liegt danach im Streifen, unabhaengig von der Zielstufe.
  */
  const current = map.project([coords.lon, coords.lat]);
  const dx = targetX - box.width / 2;
  const dy = targetY - box.height / 2;
  const center = map.unproject([current.x + dx, current.y + dy]);

  map.easeTo({
    center,
    ...(zoom == null ? {} : { zoom }),
    duration: reducedMotion() ? 0 : 750,
    essential: true,
  });
}

/**
 * Fokus ohne Verbindung: nur verschieben, Zoom behalten, wenn `zoom` null ist.
 * Der sichtbare Streifen und `leftInset` bestimmen das Ziel — sonst liegt der
 * Punkt hinter dem Detail-Panel.
 */
export function focusCamera(
  map: MlMap,
  coords: { lat: number; lon: number },
  zoom: number | null,
  insets: CameraInsets,
): void {
  const box = boxOf(map);
  const padding = fitPadding(box, insets);
  flyToPoint(map, coords, zoom, padding.strip, focusX(box, insets.left ?? 0));
}

export { LEG_MAX_ZOOM, ROUTE_MAX_ZOOM };
