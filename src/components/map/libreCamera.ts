import * as ml from "maplibre-gl";
import type { Map as MlMap } from "maplibre-gl";
import { parseCoords } from "@/lib/coords";
import { fitPadding, focusX, type Box } from "./fitPadding";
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

/**
 * „Kein Rand" für `easeTo`.
 *
 * MapLibre merkt sich den `padding` einer Kamera-Fahrt (`_padding`) und
 * benutzt ihn DANACH weiter: `project()` und jede weitere Fahrt rechnen mit
 * dem Stand weiter. Wer den Versatz selbst rechnet (`fitRoute`, `flyToPoint`),
 * muss ihn deshalb ausdrücklich auf null setzen — sonst wird derselbe Versatz
 * zweimal angewendet.
 *
 * Gemessen (07.12.): Nach einem Haltestellen-Fokus blieb `padding.left = 444`
 * stehen; `fitRoute` schob die Route noch einmal um 222 px nach rechts, der
 * Endpunkt Bozen lag bei x=1108 in einem 900-px-Fenster — also ausserhalb.
 */
const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

/** Abstand der Route zur Blattkante beim Einpassen (px). */
const ROUTE_BOTTOM_MARGIN = 10;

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

/** Geografische Ausdehnung, wie sie `LngLatBounds` liefert. */
export interface LngLatBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** Weltbreite in Pixeln auf Stufe 0 (MapLibre-Standardkugeleinteilung). */
const WORLD_PX_Z0 = 512;
const MAX_MERCATOR_LAT = 85.05112878;

const mercLat = (y: number) => {
  const clamped = Math.max(0, Math.min(1, y));
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * clamped))) * 180) / Math.PI;
};

const mercY = (lat: number) => {
  const clamped = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  return (1 - Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360)) / Math.PI) / 2;
};

/**
 * Zoomstufe, bei der `bounds` in das Pixel-Rechteck passt.
 *
 * Warum nicht `map.fitBounds`: in der gebauten App (gemessen 29.10.) lag das
 * Ziel bei z5.97, der Stil setzt aber `minZoom` 13. `fitBounds` quittiert ein
 * Ziel ausserhalb des erlaubten Bereichs still — kein Fehler, keine Warnung,
 * die Kamera bleibt stehen (`map.getZoom()` unveraendert, keine
 * Canvas-Transform). `easeTo` mit derselben Stufe bewegte die Karte.
 *
 * Deshalb wird hier gerechnet, was MapLibre sonst intern tut, und das
 * Ergebnis offen auf `[minZoom, maxZoom]` geklemmt. Web-Mercator: die
 * Pixel-Ausdehnung ist `worldPx * dLng / 360` waagerecht und
 * `worldPx * |dY|` senkrecht.
 */
export function zoomForBox(
  bounds: LngLatBox,
  box: Box,
  maxZoom: number = ROUTE_MAX_ZOOM,
  minZoom: number = 0,
): number {
  const dLng = Math.max(1e-6, Math.abs(bounds.east - bounds.west));
  const dY = Math.max(1e-9, Math.abs(mercY(bounds.south) - mercY(bounds.north)));

  const fitX = (box.width * 360) / (dLng * WORLD_PX_Z0);
  const fitY = box.height / (dY * WORLD_PX_Z0);
  const raw = Math.log2(Math.max(1e-9, Math.min(fitX, fitY)));

  return Math.min(maxZoom, Math.max(minZoom, raw));
}

/** Mittelpunkt einer Ausdehnung (fuer `easeTo`). */
export function centerOf(bounds: LngLatBox): [number, number] {
  const lat = (bounds.north + bounds.south) / 2;
  // Waagerecht ueber die kuerzere Seite, falls die Route den 180. Grad quert.
  const lng =
    Math.abs(bounds.east - bounds.west) > 180
      ? ((((bounds.east + bounds.west) / 2 + 180) % 360) + 360) % 360 - 180
      : (bounds.east + bounds.west) / 2;
  return [lng, lat];
}

/** Muss nachgezogen werden, wenn sich die Insets geaendert haben? (siehe Aufrufer) */
const INSET_EPSILON = 2;

export function shouldRefitOnInsets(before: CameraInsets, after: CameraInsets): boolean {
  const differs = (a: number | undefined, b: number | undefined) =>
    Math.abs((b ?? 0) - (a ?? 0)) > INSET_EPSILON;
  return differs(before.top, after.top) || differs(before.bottom, after.bottom) || differs(before.left, after.left);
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
  const boundsBox: LngLatBox = {
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  };

  /*
    Eigene Rechnung statt `fitBounds` — Begruendung bei `zoomForBox`. Die
    Raender aus `fitPadding` bestimmen dabei, in welchem Pixel-Rechteck die
    Route liegen soll; ohne sie wuerde sie hinter Sheet oder Suchspalte
    landen. Weil `easeTo` anders als `fitBounds` NICHT selbst auf den
    sichtbaren Streifen zentriert, wird der Mittelpunkt zusaetzlich um die
    halbe Randdifferenz verschoben.
  */
  const left = padding.topLeft[0];
  const top = padding.topLeft[1];
  const right = padding.bottomRight[0];
  /*
    `ROUTE_BOTTOM_MARGIN` zusaetzlich: die Route sass mit ihrer Spitze genau
    auf der Blattkante (gemessen 17.12.: 579 von 580 px). Ein kleiner Abstand
    haelt den Endpunkt sichtbar; der Versatz wandert um die Haelfte mit,
    damit die Route mittig im verbleibenden Feld bleibt.
  */
  const bottom = padding.bottomRight[1] + ROUTE_BOTTOM_MARGIN;

  /*
    Das freie Rechteck ist der SICHTBARE Streifen, nicht „Karte minus
    Raender": bei 20 px oben und einer Karte, die bis unter das Sheet reicht,
    waere das Rechteck hoeher als das, was man sieht. Der Streifen kommt aus
    `fitPadding` (`strip`), damit Sheet und Maske dieselbe Quelle bleiben.
    Ist er sehr flach (aufgezogenes Sheet), bleibt trotzdem Platz fuer einen
    lesbaren Ausschnitt — sonst waere die Route auf 40 px zusammengedrueckt.
  */
  /*
    Mindesthoehe 120 px auch dann, wenn der Streifen (Suchmaske + Sheet) noch
    flacher ist. Der Streifen dient weiterhin als Ziel fuer den VERSATZ
    (`offsetY`), die Zoomstufe rechnet mit dem freien Rechteck — sonst
    quetschte ein flacher Streifen die Route auf Zoomstufen unter 8.
  */
  const stripHeight = Math.max(120, padding.strip.bottom - padding.strip.top);
  const freeWidth = Math.max(40, box.width - left - right);
  const freeHeight = Math.max(40, Math.min(box.height - top - bottom, stripHeight));

  const minZoomDerKarte = typeof map.getMinZoom === "function" ? map.getMinZoom() : 0;
  const maxZoomDerKarte = typeof map.getMaxZoom === "function" ? map.getMaxZoom() : 22;
  const zoom = zoomForBox(boundsBox, { width: freeWidth, height: freeHeight }, Math.min(maxZoom, maxZoomDerKarte), minZoomDerKarte);

  /*
    Pixel-Versatz: der Zielpunkt liegt im Rechteckmittelpunkt, die Karte
    zentriert aber auf ihren eigenen Mittelpunkt. Der Versatz ist die halbe
    Differenz der Raender, in Grad bei `zoom` umgerechnet.
  */
  /*
    Pixel-Versatz in Kartenkoordinaten (y waechst nach UNTEN, wie auf dem
    Bildschirm): die Route soll im Rechteckmittelpunkt liegen, die Karte
    zentriert aber auf ihren eigenen Mittelpunkt. Beim Verschieben wandert
    das Bild nach links/oben, wenn der Zielpunkt nach rechts/unten soll.
  */
  const [lng, lat] = centerOf(boundsBox);
  const offsetX = (right - left) / 2;
  /*
    Senkrecht auf die Streifenmitte (`fitPadding.centerY`).

    Vorzeichen: Mercator-y waechst nach UNTEN. Soll die Route TIEFER stehen als
    die Kartenmitte (`centerY > height / 2`), muss der Kartenmittelpunkt nach
    OBEN — also ein negatives y. Genau das ist `centerY - height / 2`. Hier
    stand `top + freeHeight / 2`, das ergab den umgekehrten Versatz: die Route
    landete eine halbe Bildhöhe zu tief (gemessen 404 statt 248 px am
    30.10.).
  */
  /*
    Versatz in PIXELN, positiv = Zielpunkt liegt unter der Kartenmitte.

    Vorzeichen: Mercator-y waechst nach unten. Liegt das Ziel tiefer, muss der
    Kartenmittelpunkt nach OBEN — also ein negatives y in Mercator-Anteilen.
    Deshalb `-` vor dem Versatz. (Vorher stand hier `top + freeHeight/2`,
    danach kurz `+offsetY`: beides ergab den umgekehrten Versatz, die Route
    landete eine halbe Bildhoehe zu tief — gemessen 404 statt 248 px am
    30.10.)
  */
  const offsetY = padding.centerY - box.height / 2 - ROUTE_BOTTOM_MARGIN / 2;
  const worldPx = WORLD_PX_Z0 * Math.pow(2, zoom);
  const centerLng = lng + (offsetX * 360) / worldPx;
  const centerLat = mercLat(mercY(lat) - offsetY / worldPx);

  map.easeTo({
    center: [centerLng, centerLat],
    zoom,
    /* Der Versatz steckt schon in `centerLng`/`centerLat` — kein zweiter. */
    padding: NO_PADDING,
    duration: reducedMotion() ? 0 : 750,
    easing: cameraEasing,
    essential: true,
  });
}

/**
 * Fokusflug auf einen Punkt im sichtbaren Streifen.
 *
 * Der Punkt wird über `project`/`unproject` verschoben, nicht über MapLibres
 * `padding` (siehe `NO_PADDING`): zwei Quellen für denselben Versatz ergaben
 * am 07.12. eine doppelt verschobene Karte.
 */
/**
 * Kräftige ease-in-out-Kurve für Kamerafahrten (≈ cubic-bezier(.77, 0, .175, 1)).
 * MapLibres eingebaute Kurve ist quadratisch und wirkt bei langen Flügen
 * weicher, als sie soll — Start und Landung sollen entschieden sein.
 */
export const cameraEasing = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function flyToPoint(
  map: MlMap,
  coords: { lat: number; lon: number },
  zoom: number | null,
  strip: { top: number; bottom: number },
  targetX: number,
  duration = 750,
): void {
  const box = boxOf(map);
  const targetY = strip.top + (strip.bottom - strip.top) / 2;

  /*
    `project` rechnet mit dem zuletzt gesetzten `padding`. Steht dort noch
    einer, ist der Ausgangspunkt um dessen halbe Breite verschoben und der
    Versatz unten doppelt. Deshalb hier zuerst neutralisieren.

    (`setPadding` verschiebt die Kamera nicht, es aendert nur die Rechnung —
    der Sprung, den man dabei sehen koennte, entsteht erst durch `easeTo`.)
  */
  map.setPadding?.(NO_PADDING);

  const currentZoom = map.getZoom();
  const targetZoom = zoom ?? currentZoom;
  const current = map.project([coords.lon, coords.lat]);

  /*
    Zwei Korrekturen, die zusammen gehoeren — ohne sie landete der Punkt nicht
    dort, wo `targetX`/`targetY` ihn haben wollen (gemessen 12.12. in der
    gebauten App: die Start-Haltestelle sass nach einem Fokus aus dem
    Routen-Zoom bei `x = -3359` weit links vom Bild, „es zoomt irgendwohin").

    1. Vorzeichen: der Versatz ist die Verschiebung des PUNKTS gegenüber der
       Kartenmitte. Der Mittelpunkt muss deshalb auf die GEGENSEITE — sonst
       landet der Punkt gespiegelt (Ziel rechts -> Punkt links).
    2. Zoomstufe: `project`/`unproject` rechnen mit der JETZIGEN Stufe, der
       Versatz gilt aber nach dem Flug (`targetZoom`). Ein Pixel bei
       `currentZoom` ist `2^(currentZoom - targetZoom)` Pixel bei
       `targetZoom`; ohne diese Umrechnung wächst der Fehler mit jeder
       Zoomstufe (z10.8 -> z15: Faktor 18).
  */
  const scale = Math.pow(2, currentZoom - targetZoom);
  const dx = (targetX - box.width / 2) * scale;
  const dy = (targetY - box.height / 2) * scale;
  const center = map.unproject([current.x - dx, current.y - dy]);

  map.easeTo({
    center,
    ...(zoom == null ? {} : { zoom }),
    padding: NO_PADDING,
    duration: reducedMotion() ? 0 : duration,
    easing: cameraEasing,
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
  duration?: number,
): void {
  const box = boxOf(map);
  const padding = fitPadding(box, insets);
  flyToPoint(map, coords, zoom, padding.strip, focusX(box, insets.left ?? 0), duration);
}


/**
 * „Bewegung reduzieren" des Systems. jsdom kennt `matchMedia` nicht — dann
 * gilt `false` (Animation an), wie im Browser ohne gesetzte Praeferenz.
 */
export function reducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}



/** Staerkster Zoom fuer eine ganze Route — darueber verliert sie den Rahmen. */
export const ROUTE_MAX_ZOOM = 13;
/** Staerkster Zoom fuer eine einzelne Etappe. */
export const LEG_MAX_ZOOM = 16;

/**
 * Index des naechsten Spurpunkts zu einer Koordinate.
 *
 * Verschoben aus `strip.ts` (Leaflet-Fassung), weil `MapView` sie fuer die
 * Fahrtspur braucht und `strip.ts` mit der Engine entfallen ist. Reine
 * Rechnung, keine Karten-API — deshalb hier bei der Kamera, wo die Spur
 * ausgewertet wird.
 */
export function nearestPathIndex(
  points: Array<[number, number]>,
  coords: { lat: number; lon: number },
): number {
  let bester = 0;
  let besterAbstand = Infinity;
  for (let index = 0; index < points.length; index += 1) {
    const dLat = points[index][0] - coords.lat;
    const dLon = points[index][1] - coords.lon;
    const abstand = dLat * dLat + dLon * dLon;
    if (abstand < besterAbstand) {
      besterAbstand = abstand;
      bester = index;
    }
  }
  return bester;
}


