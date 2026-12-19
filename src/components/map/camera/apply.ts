import * as ml from "maplibre-gl";
import { cameraEasing, type CameraMove } from "./decision";

/**
 * Eine Entscheidung in genau EINE MapLibre-Bewegung uebersetzen.
 *
 * `easeTo` fuer sanftes Gleiten (kleine Wege, reine Verschiebungen),
 * `flyTo` fuer weite Fahrten mit Zoomwechsel: die Van-Wijk-Kurve zoomt auf
 * dem Weg leicht heraus, fliegt den Korridor entlang und landet am Ziel —
 * konstant in der gefuehlten Geschwindigkeit, egal ob 500 m oder 40 km.
 */

/** „Kein Rand" fuer Kamera-Fahrten — siehe Erklaerung in `libreCamera`. */
export const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

/** Van-Wijk-Kurve: sanfter Bogen statt geradem Rutschen. */
export const FLIGHT_CURVE = 1.6;
/** Etwas langsamer als der MapLibre-Standard (1.2) — ruhiger, nicht zaeh. */
export const FLIGHT_SPEED = 0.8;
/** Obergrenze fuer eine Fahrt, damit weite Sprünge nicht endlos wirken. */
export const MAX_FLIGHT_MS = 950;

export function applyCameraMove(map: ml.Map, move: CameraMove): boolean {
  if (move.kind === "none") return false;

  /*
    Laufende Bewegung abbrechen, bevor die neue startet: keine ueberholenden
    Fahrten, die alte und neue Absicht mischen. `stop` ist idempotent.
  */
  map.stop?.();
  map.setPadding?.(NO_PADDING);

  if (move.kind === "ease") {
    map.easeTo({
      center: move.center,
      zoom: move.zoom,
      padding: NO_PADDING,
      duration: move.duration,
      ...(move.duration > 0 ? { easing: cameraEasing } : {}),
      essential: true,
    });
    return true;
  }

  map.flyTo({
    center: move.center,
    zoom: move.zoom,
    padding: NO_PADDING,
    curve: FLIGHT_CURVE,
    speed: FLIGHT_SPEED,
    maxDuration: MAX_FLIGHT_MS,
    essential: true,
  });
  return true;
}
