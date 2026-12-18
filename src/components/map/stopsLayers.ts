import type * as ml from "maplibre-gl";

import { DARK, LIGHT } from "./styles/palette.generated";
import { legColors } from "./styles/preview/route";
import type { Layer } from "./mapLayer";

/**
 * Die Haltestellen der Karte — Quelle und Layer an EINER Stelle.
 *
 * Warum ausgelagert: die Fahrplanauskunft und die Kartenvorschau auf der
 * Landing Page zeichnen dieselben Punkte. Solange die Vorschau eine eigene
 * Kopie hatte, fehlten dort Cluster und Beschriftung (gemeldet 31.10.). Zwei
 * Bauweisen derselben Sache laufen immer auseinander.
 *
 * Diese Datei kennt kein MapLibre-Laufzeitobjekt, nur Typen: dadurch laesst sie
 * sich importieren, ohne die Karte zu bauen (Tests, Server).
 */

/** Palette zur Stil-ID — hell oder dunkel. */
export function paletteFor(layer: Layer | undefined) {
  return layer === "contrast" ? DARK : LIGHT;
}

/**
 * Ab dieser Zoomstufe erscheinen Haltestellen auf der Karte — dieselbe
 * Untergrenze wie bei den Fahrzeugen. Darunter ist die Karte so weit weg,
 * dass die Punkte nur noch Rauschen waeren (Wunsch 18.12.).
 */
export const STOP_MIN_ZOOM = 6;

/** Die Haltestellen-Quelle mit Clustering. */
export function stopsSourceSpec() {
  return {
    type: "geojson" as const,
    data: { type: "FeatureCollection" as const, features: [] },
    cluster: true,
    clusterRadius: 44,
    /*
      Ab z17 loesen sich Cluster auf — wie bei Leaflet
      (`disableClusteringAtZoom: 17`). Vorher war es z16; die Cluster
      verschwanden damit zu frueh beim Hineinzoomen (Wunsch 18.12.).
    */
    clusterMaxZoom: 16,
    clusterProperties: {
      trains: ["+", ["case", ["==", ["get", "kind"], "train"], 1, 0]],
      buses: ["+", ["case", ["==", ["get", "kind"], "bus"], 1, 0]],
      cables: ["+", ["case", ["==", ["get", "kind"], "cableway"], 1, 0]],
    },
  };
}

/** Cluster-Kreis, Einzelpunkt und Beschriftung — dieselben Layer wie in der App. */
export function addStopLayers(map: ml.Map, palette: ReturnType<typeof paletteFor>): void {
  const farben = legColors(palette === DARK);

  if (!map.getLayer("stops-cluster")) {
    map.addLayer({
      id: "stops-cluster",
      type: "circle",
      source: "stops",
      minzoom: STOP_MIN_ZOOM,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": palette.stop,
        "circle-opacity": 0.92,
        /* Radius waechst mit der Wurzel der Anzahl (2·√n), angenaehert ueber
           Stuetzstellen — `sqrt` kennt MapLibre nicht als Ausdruck. */
        "circle-radius": [
          "interpolate",
          ["linear"],
          ["get", "point_count"],
          2, 9,
          5, 11,
          10, 13.5,
          20, 16.5,
          40, 19.5,
          80, 22.5,
          150, 25,
          300, 26,
        ],
      },
    });
  }

  if (!map.getLayer("stops-point")) {
    map.addLayer({
      id: "stops-point",
      type: "circle",
      source: "stops",
      minzoom: STOP_MIN_ZOOM,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 4, 17, 7],
        "circle-color": [
          "match",
          ["get", "kind"],
          "train", farben.train,
          "bus", farben.bus,
          "cableway", farben.cableway,
          "replacement", farben.replacement,
          farben.bus,
        ],
        "circle-stroke-color": palette.pinStroke,
        "circle-stroke-width": 1.5,
        "circle-opacity": 1,
      },
    });
  }

  if (!map.getLayer("stops-label")) {
    map.addLayer({
      id: "stops-label",
      type: "symbol",
      source: "stops",
      filter: ["!", ["has", "point_count"]],
      /* Ab z12 lesbar: ab z11 stehen die Halte, ab z12 will man die Namen. */
      minzoom: 12,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 12, 10, 15, 11, 17, 12],
        "text-offset": [0, 1.1],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: {
        "text-color": palette.label,
        "text-halo-color": palette.labelHalo,
        "text-halo-width": 1.4,
      },
    });
  }
}
