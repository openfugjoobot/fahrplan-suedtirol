import type * as ml from "maplibre-gl";

import type { Vehicle } from "@/domain/vehicle";
import { DARK, LIGHT } from "./styles/palette.generated";
import type { Layer } from "./mapLayer";

/**
 * Die Fahrzeugpunkte der Karte — Quelle und Layer an EINER Stelle.
 *
 * Kein MapLibre-Laufzeitobjekt, nur Typen: die Datei lässt sich ohne Karte
 * importieren (Tests, Server), wie `stopsLayers.ts`.
 *
 * Gezeichnet wird per GeoJSON-Quelle statt als DOM-Marker: bei ~290 Fahrzeugen
 * und einem Takt von 5 s wäre jeder Marker ein eigener Layout-Vorgang, die
 * Quelle tauscht nur `setData`.
 */

export const VEHICLES_SOURCE = "vehicles";
/** Sammelpunkte (mehrere Fahrzeuge an einem Ort) als eigene Quelle. */
export const VEHICLES_CLUSTER_SOURCE = "vehicle-clusters";
export const VEHICLES_HALO_LAYER = "vehicles-halo";
export const VEHICLES_DOT_LAYER = "vehicles-dot";
export const VEHICLES_LABEL_LAYER = "vehicles-label";
export const VEHICLES_CLUSTER_LAYER = "vehicles-cluster";
export const VEHICLES_CLUSTER_LABEL_LAYER = "vehicles-cluster-label";

/** Zwei Bildnamen: Bus (Voreinstellung) und Zug (nur STA). */
export const VEHICLE_ICON_BUS = "vehicle-bus";
export const VEHICLE_ICON_TRAIN = "vehicle-train";

/** Praefix je Bildname: `line-313`, `line-10A`. */
export const LINE_LABEL_PREFIX = "line-label-";

/**
 * Ab dieser Zoomstufe erscheinen Fahrzeuge auf der Karte.
 *
 * Darunter liegen zu viele Busse und Zuege ueber das ganze Land verteilt —
 * die Karte wird zur Punktwolke, und die Sammelpunkte sagen bei der
 * Uebersicht wenig (gemeldet 18.12.: „ich sehe sie immer"). Ab z15 loesen
 * sich die Cluster in Einzelfahrzeuge auf (siehe `clusterRadiusForZoom`).
 * Haltestellen sind erst ab z12 sichtbar (`STOPS_ZOOM`) — die beiden Stufen
 * duerfen unabhaengig bleiben (Wunsch 19.12.: „Fahrzeuge passt").
 */
export const VEHICLE_MIN_ZOOM = 10;

export function paletteFor(layer: Layer | undefined) {
  return layer === "contrast" ? DARK : LIGHT;
}

export function vehicleClustersSourceSpec() {
  return {
    type: "geojson" as const,
    data: { type: "FeatureCollection" as const, features: [] },
  };
}

/** Sammelpunkt: Punkt mit Anzahl im Kreis. */
export function clustersToFeatures(
  clusters: Array<{ key: string; lat: number; lon: number; count: number }>,
): { type: "FeatureCollection"; features: VehicleFeature[] } {
  return {
    type: "FeatureCollection",
    features: clusters
      .filter((cluster) => cluster.count > 1)
      .map((cluster) => ({
        type: "Feature" as const,
        id: cluster.key,
        geometry: {
          type: "Point" as const,
          coordinates: [cluster.lon, cluster.lat] as [number, number],
        },
        properties: {
          id: cluster.key,
          count: cluster.count,
          line: String(cluster.count),
          train: false,
          color: LIGHT.lines.bus,
        },
      })),
  };
}

export function vehiclesSourceSpec() {
  return {
    type: "geojson" as const,
    data: { type: "FeatureCollection" as const, features: [] },
    /*
      Kennung des Features aus der Property, nicht aus der Quelle: MapLibre
      kürzt `feature.id` bei numerischen Teilen zu einer Zahl ab (`111126_…`
      wurde zu `111126`, gemessen 11.11.) — damit wäre der Popup-Schlüssel
      falsch. `promoteId` lässt die volle Zeichenkette durch.
    */
    promoteId: "id" as const,
  };
}

export interface VehicleFeature {
  type: "Feature";
  id: string;
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: {
    /** Fahrt-Kennung — MapLibre liefert sie über `promoteId` als Feature-ID. */
    id: string;
    /** Nur Sammelpunkte: Anzahl der Fahrzeuge. */
    count?: number;
    line: string;
    train: boolean;
    /** Füllfarbe des Punkts (Palette, nicht Literal). */
    color: string;
  };
}

/**
 * Fahrzeuge → GeoJSON. Die Farbe wird hier gesetzt, weil WebGL keine
 * CSS-Variablen kennt — wie bei den Haltestellen (`stopsLayers`).
 */
export function vehiclesToFeatures(
  vehicles: Vehicle[],
  palette: ReturnType<typeof paletteFor> = LIGHT,
): { type: "FeatureCollection"; features: VehicleFeature[] } {
  return {
    type: "FeatureCollection",
    features: vehicles.map((vehicle) => ({
      type: "Feature" as const,
      id: vehicle.id,
      geometry: {
        type: "Point" as const,
        coordinates: [vehicle.lon, vehicle.lat] as [number, number],
      },
      properties: {
        id: vehicle.id,
        line: vehicle.line,
        train: vehicle.train,
        color: vehicle.train ? palette.lines.train : palette.lines.bus,
      },
    })),
  };
}

/**
 * Halo, Punkt und Liniennummer.
 *
 * Der Halo ist ein eigener Kreis darunter (nicht `circle-stroke`), weil Punkt
 * und Label über einem Symbol sitzen: die Kartenfarbe als Rand hebt den
 * Fahrzeugpunkt auf jeder Basemap ab, ohne im Dunkelmodus zu blenden.
 */
/**
 * Quelle und Layer sicherstellen — auch nach einem Stilwechsel.
 *
 * `setStyle` (Kartentyp in der Kopfzeile, Theme) wirft alle Quellen und Layer
 * weg. Ohne diese Funktion blieben die Fahrzeuge danach unsichtbar, obwohl der
 * Schalter auf „An" steht (im Review aufgefallen, 11.11.). Jeder Schritt prüft
 * selbst, ob er schon da ist — mehrfach aufrufbar.
 */
export function ensureVehicleLayers(map: ml.Map, palette: ReturnType<typeof paletteFor>): void {
  if (!map.getSource(VEHICLES_SOURCE)) {
    map.addSource(VEHICLES_SOURCE, vehiclesSourceSpec());
  }

  if (!map.getLayer(VEHICLES_HALO_LAYER)) {
    map.addLayer({
      id: VEHICLES_HALO_LAYER,
      type: "circle",
      source: VEHICLES_SOURCE,
      minzoom: VEHICLE_MIN_ZOOM,
      paint: {
        /*
          Helle Scheibe mit farbigem Ring unter dem Symbol: hebt das Icon von
          der Basemap ab und grenzt es gegen die eigenen Fahrzeugpunkte ab
          (Wunsch 12.11.: „blaue Umrandung"). 12 px Radius, damit der Ring
          das 16-px-Symbol umschliesst, ohne es zu beschneiden.
        */
        "circle-radius": 12,
        "circle-color": palette.pinSurface,
        "circle-opacity": 1,
        "circle-stroke-color": palette.lines.bus,
        "circle-stroke-width": 1.5,
      },
    });
  }

  if (!map.getLayer(VEHICLES_DOT_LAYER)) {
    map.addLayer({
      id: VEHICLES_DOT_LAYER,
      type: "symbol",
      source: VEHICLES_SOURCE,
      minzoom: VEHICLE_MIN_ZOOM,
      layout: {
        "icon-image": ["case", ["get", "train"], VEHICLE_ICON_TRAIN, VEHICLE_ICON_BUS],
        /* Bild ist 32 px, angezeigt werden 16 px. */
        "icon-size": 0.5,
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        /*
          Die 16-px-Grafik steckt in einer 32-px-Textur; ohne diese Angabe
          rechnet MapLibres Trefferprüfung mit der Texturgröße und verfehlt den
          sichtbaren Punkt (gemessen 11.11.: Klick traf nur das Zentrum, der
          Cursor zeigte keinen Zeiger).
        */
        "icon-padding": 0,
      },
      paint: {
        "icon-color": ["get", "color"],
      },
    });
  }

  // Sammelpunkte: eigener Kreis mit der Anzahl, ohne Symbol daneben.
  if (!map.getSource(VEHICLES_CLUSTER_SOURCE)) {
    map.addSource(VEHICLES_CLUSTER_SOURCE, vehicleClustersSourceSpec());
  }

  if (!map.getLayer(VEHICLES_CLUSTER_LAYER)) {
    /*
      Eigene Form, nicht der Haltestellen-Cluster: der ist ein gefuellter blauer
      Kreis mit Anzahl. Ein Fahrzeug-Cluster waere damit nicht zu
      unterscheiden — man haelt es fuer Haltestellen (gemeldet 12.11.).
      Deshalb: heller Ring in Busfarbe, Anzahl innen dunkel, kleiner als ein
      Haltestellen-Cluster.
    */
    map.addLayer({
      id: VEHICLES_CLUSTER_LAYER,
      type: "circle",
      source: VEHICLES_CLUSTER_SOURCE,
      minzoom: VEHICLE_MIN_ZOOM,
      paint: {
        // Wächst mit der Wurzel der Anzahl; bleibt unter dem Haltestellen-Cluster.
        "circle-radius": [
          "interpolate", ["linear"], ["sqrt", ["get", "count"]],
          1, 10, 3, 12, 6, 14, 10, 16,
        ],
        "circle-color": palette.pinSurface,
        "circle-opacity": 0.95,
        "circle-stroke-color": palette.lines.bus,
        "circle-stroke-width": 2.5,
      },
    });
  }

  if (!map.getLayer(VEHICLES_CLUSTER_LABEL_LAYER)) {
    map.addLayer({
      id: VEHICLES_CLUSTER_LABEL_LAYER,
      type: "symbol",
      source: VEHICLES_CLUSTER_SOURCE,
      minzoom: VEHICLE_MIN_ZOOM,
      layout: {
        "text-field": ["get", "count"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-allow-overlap": true,
      },
      paint: {
        /* Dunkel im Ring: weisse Zahl auf weissem Ring waere unsichtbar. */
        "text-color": palette.lines.bus,
      },
    });
  }

  if (!map.getLayer(VEHICLES_LABEL_LAYER)) {
    /*
      Liniennummer als abgerundetes Feld, das an den Punkt anschliesst — wie
      eine Badge am Marker, nicht wie freier Text daneben (Wunsch 12.11.).
      Ein eigenes Bild statt Text: MapLibre kann Text nicht flaechig fuellen,
      und `text-field` mit Hintergrund gibt es nicht. Die Breite haengt an der
      Nummer, deshalb ein Bild je Linie (gecacht, siehe `ensureLineLabels`).
    */
    map.addLayer({
      id: VEHICLES_LABEL_LAYER,
      type: "symbol",
      source: VEHICLES_SOURCE,
      minzoom: VEHICLE_MIN_ZOOM,
      layout: {
        "icon-image": ["concat", LINE_LABEL_PREFIX, ["get", "line"]],
        /* 2-fach gezeichnet, auf halbe Groesse gezeigt (Retina-scharf). */
        "icon-size": 0.5,
        "icon-anchor": "left",
        /*
          Abstand zwischen Mittelpunkt und linker Badge-Kante. MapLibre teilt
          den Wert vorher durch `icon-size`: 28 -> 14 px. Der Halo reicht bis
          12 px, so bleiben 2 px Luft zum Ring.
        */
        "icon-offset": [28, 0],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    });
  }
}
