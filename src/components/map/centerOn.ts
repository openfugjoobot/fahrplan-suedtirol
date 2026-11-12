import type * as ml from "maplibre-gl";
import type { CenterInsets } from "./centerPadding";
import { centerPadding } from "./centerPadding";

/** Ziel, das ins sichtbare Feld gerückt werden soll. */
export interface CenterOn {
  lat: number;
  lon: number;
  /** Ohne Angabe bleibt der Zoom, wie er ist (Haltestelle, Fahrzeug). */
  zoom?: number;
  durationMs?: number;
}

/**
 * Baut die Zentrier-Funktion: Ziel ins sichtbare Feld rücken.
 *
 * Dieselbe Rechnung für Haltestelle und Fahrzeug — die Karte weiß, wo
 * Suchspalte und Blatt stehen (`insets`, `stripBottom`), der Aufrufer nur, was
 * er zeigen will. `padding` statt `panBy`: MapLibre rechnet es in den
 * `easeTo`-Zielpunkt ein, ein zweites Verschieben wäre ein Sprung.
 */
export function makeCenterOn(
  getMap: () => ml.Map | null,
  getInsets: () => { insets: CenterInsets; stripBottom: number },
): (target: CenterOn) => void {
  return ({ lat, lon, zoom, durationMs = 350 }) => {
    const map = getMap();
    if (!map) return;
    const { insets, stripBottom } = getInsets();
    const box = map.getCanvas();
    const pad = centerPadding(
      { width: box.clientWidth, height: box.clientHeight },
      insets,
      stripBottom,
    );
    map.easeTo({
      center: [lon, lat],
      // Ohne Angabe bleibt der Zoom: wer einen Punkt antippt, will ihn nicht
      // plötzlich größer sehen, nur ins Bild gerückt.
      zoom: zoom ?? map.getZoom(),
      duration: durationMs,
      padding: pad,
    });
  };
}
