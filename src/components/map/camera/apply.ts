import * as ml from "maplibre-gl";
import type { CameraMove } from "./decision";

/**
 * Eine Entscheidung in genau eine MapLibre-Bewegung übersetzen.
 * Dieselben Parameter wie der Standort-Knopf: `flyTo` mit `curve 1.42` und
 * `speed 1.8`. Kein `maxDuration` (MapLibre setzt dann duration 0 und die
 * Kamera springt), keine eigene `easing`, kein `essential` (sonst wird
 * „Bewegung reduzieren“ ignoriert). Details: ADR 0009.
 */

/**
 * MapLibres eigene Flugparameter (`flyTo`-Vorgaben, ) — mit einer
 * Abweichung: `speed` 1.8 statt 1.2, also die Haelfte schneller. MapLibre
 * rechnet die Dauer aus Strecke und Zoomunterschied, die Dauer faellt also
 * genau um diesen Faktor.
 * Gemessen an der gebauten Karte: Bozen–Meran z13->z15 rund 1,9 s statt 3,3 s.
 */
export const FLIGHT_CURVE = 1.42;
export const FLIGHT_SPEED = 1.8;

export function applyCameraMove(map: ml.Map, move: CameraMove): boolean {
  if (move.kind === "none") return false;

  /*
    `flyTo` stoppt eine laufende Bewegung selbst, bevor es die neue beginnt —
    kein ueberholender Rest, kein eigener `stop`-Aufruf noetig.
  */
  map.flyTo({
    center: move.center,
    zoom: move.zoom,
    curve: FLIGHT_CURVE,
    speed: FLIGHT_SPEED,
  });
  return true;
}

/**
 * Kurzform fuer Aufrufer, die nur einen Punkt fahren wollen.
 * `zoom` fehlt = aktuelle Stufe behalten (so macht es der Standort-Knopf).
 */
export function flyToNative(map: ml.Map, center: [number, number], zoom?: number): void {
  applyCameraMove(map, {
    kind: "fly",
    center,
    zoom: typeof zoom === "number" ? zoom : map.getZoom(),
  });
}
