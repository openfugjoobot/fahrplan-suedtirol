import * as ml from "maplibre-gl";
import type { CameraMove } from "./decision";

/**
 * Eine Entscheidung in genau EINE MapLibre-Bewegung uebersetzen.
 *
 * Vorbild ist der Standort-Knopf: `GeolocateControl` ruft
 * `map.flyTo({ center, zoom })` ohne eigene Dauer, Kurve oder Grenze, und
 * MapLibre rechnet daraus die Van-Wijk-Fahrt. Diese Datei setzt dieselben
 * Vorgaben — nicht eigene. Die Zahlen stehen trotzdem explizit hier, damit ein
 * MapLibre-Update die Fahrt nicht unbemerkt veraendert (Vorgaben 6.16:
 * `curve 1.42`, `speed 1.2`).
 *
 * Zwei Dinge stehen bewusst NICHT mehr drin:
 *
 * - **`maxDuration` ist kein Deckel.** MapLibre setzt bei
 *   `duration > maxDuration` die Dauer auf 0 (`flyTo`), die Kamera springt
 *   also — genau bei den weiten Fahrten, fuer die die Fahrt gedacht war.
 *   Gemessen 25.12. in der gebauten Karte: z13 -> z11 sprang sofort ans Ziel,
 *   waehrend die nativen Knoepfe ~530 ms fuhren.
 * - **Keine eigene `easing`.** MapLibres Vorgabe `bezier(.25,.1,.25,1)` ist
 *   eine Ease-out-Kurve: sofort los, weich landen. Die frueher hier benutzte
 *   Ease-in-out-Kurve legte in den ersten 100 ms nur 7 % der Strecke zurueck
 *   und die Haelfte im Fenster 100–200 ms — das las sich als „haengt, dann
 *   ruckt".
 *
 * Auch `essential` fehlt: ohne das Kennzeichen beachtet MapLibre
 * „Bewegung reduzieren" selbst (es springt dann ans Ziel) — genau wie bei den
 * nativen Knoepfen.
 */

/**
 * MapLibres eigene Flugparameter (`flyTo`-Vorgaben, Stand 6.16) — mit einer
 * Abweichung: `speed` 1.8 statt 1.2, also die Haelfte schneller. MapLibre
 * rechnet die Dauer aus Strecke und Zoomunterschied, die Dauer faellt also
 * genau um diesen Faktor (Wunsch 25.12.: „Zoomen alles etwas schneller").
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
 *
 * `zoom` fehlt = aktuelle Stufe behalten (so macht es der Standort-Knopf).
 */
export function flyToNative(map: ml.Map, center: [number, number], zoom?: number): void {
  applyCameraMove(map, {
    kind: "fly",
    center,
    zoom: typeof zoom === "number" ? zoom : map.getZoom(),
  });
}
