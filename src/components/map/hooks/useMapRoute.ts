import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import {
  connectionPoints,
  legPoints,
  fitRoute,
  routeKey,
  type CameraInsets,
  ROUTE_MAX_ZOOM,
  LEG_MAX_ZOOM,
} from "../libreCamera";
import type { CameraController } from "../camera/controller";
import { paletteFor } from "../stopsLayers";
import { DARK } from "../styles/palette.generated";
import { legColors } from "../styles/preview/route";
import type { Connection } from "@/domain/connection";
import type { Layer } from "../mapLayer";
import { SOURCE_ROUTE, applyConnection } from "./sources";

export interface UseMapRouteOptions {
  /** Kartenstil — die Palette haengt daran (hell/dunkel). */
  layer: Layer;
  /** Wird eine Fahrspur gezeigt? Dann werden Haltestellen gedaempft. */
  tripRunActive: boolean;
  /** Insets des sichtbaren Feldes (Rueckfallebene ohne Controller). */
  insets: CameraInsets;
  /** Zentraler Kamera-Controller. */
  camera?: CameraController | null;
  /** Route automatisch einpassen; aus, solange der Standort verfolgt wird. */
  fit?: boolean;
}

export interface MapRouteControls {
  /** Verbindung schreiben, wenn die Quellen stehen (Stilwechsel). */
  apply: (connection: Connection | null) => void;
  /** Daempfung nachziehen (Stilwechsel baut Layer mit Originalwerten). */
  applyDimming: (dim: boolean) => void;
}

/**
 * Haltestellen und Cluster daempfen, solange eine Route gezeigt wird.
 * Gedaempft werden genau die Elemente, die NICHT zur gezeigten Fahrt
 * gehoeren: alle Haltestellen (`stops-point`, `stops-cluster`) und ihre
 * Beschriftung. Die Halte der Route liegen in `route-stops` und bleiben
 * unveraendert.
 */
export function applyDim(
  map: ml.Map | null,
  dim: boolean,
  palette: ReturnType<typeof paletteFor>,
): void {
  if (!map) return;
  const stopsColors = legColors(palette === DARK);

  if (map.getLayer("stops-point")) {
    map.setPaintProperty(
      "stops-point",
      "circle-color",
      dim
        ? palette.stopMuted
        : [
            "match",
            ["get", "kind"],
            "train",
            stopsColors.train,
            "bus",
            stopsColors.bus,
            "cableway",
            stopsColors.cableway,
            "replacement",
            stopsColors.replacement,
            stopsColors.bus,
          ],
    );
    map.setPaintProperty(
      "stops-point",
      "circle-opacity",
      dim ? 0.35 : ["case", ["get", "active"], 1, 0.55],
    );
  }
  if (map.getLayer("stops-cluster")) {
    map.setPaintProperty("stops-cluster", "circle-color", dim ? palette.stopMuted : palette.stop);
    map.setPaintProperty("stops-cluster", "circle-opacity", dim ? 0.35 : 0.92);
  }
  if (map.getLayer("stops-label")) {
    map.setPaintProperty("stops-label", "text-opacity", dim ? 0.35 : 1);
  }
}

/**
 * Verbindung: Linie je Etappe, Halte, Start/Ziel, Einpassen und Etappen-Fokus.
 * Das Einpassen ist nur noch eine Absicht an den Controller: keine eigenen
 * Timer, kein Nachflug nach dem Sheet-Setzen. Der Controller fuehrt genau
 * eine Bewegung aus und verschiebt spaeter nur, wenn das Ziel durch das
 * Blatt verdeckt wird.
 * Eingepasst wird nur, wenn sich die Strecke wirklich aendert (`routeKey`) —
 * ein Poll mit derselben Geometrie laesst die Kamera stehen.
 */
export function useMapRoute(
  map: ml.Map | null,
  connection: Connection | null,
  focusedLegIndex: number | null,
  sheetState: "list" | "detail" | null,
  options: UseMapRouteOptions,
): MapRouteControls {
  const connectionRef = useRef(connection);
  connectionRef.current = connection;
  const layerRef = useRef(options.layer);
  layerRef.current = options.layer;
  const tripRunRef = useRef(options.tripRunActive);
  tripRunRef.current = options.tripRunActive;
  const insetsRef = useRef(options.insets);
  insetsRef.current = options.insets;
  const cameraRef = useRef(options.camera);
  cameraRef.current = options.camera;
  /** Strecke, die zuletzt eingepasst wurde — `routeKey` statt Objekt-Identitaet. */
  const lastFitRef = useRef<string | null>(null);

  useEffect(() => {
    if (!map || !map.getSource(SOURCE_ROUTE)) return;
    applyConnection(map, connection);
  }, [map, connection]);

  useEffect(() => {
    applyDim(map, Boolean(connection) || options.tripRunActive, paletteFor(options.layer));
  }, [map, connection, options.tripRunActive, options.layer]);

  useEffect(() => {
    /*
      Ohne Einpassen oder ausserhalb des Details gibt es keinen Merker: der
      naechste Lauf im Detail passt wieder ein (Standort-Folgen aus, Detail
      erneut geoeffnet).
    */
    if (!map || !connection || options.fit === false || sheetState !== "detail") {
      lastFitRef.current = null;
      return;
    }

    const points =
      focusedLegIndex == null
        ? connectionPoints(connection)
        : legPoints(connection, focusedLegIndex);
    if (points.length === 0) return;

    /*
      Nur einpassen, wenn die Strecke wirklich eine andere ist: Polls und
      automatisches Neuladen liefern neue Objekte mit denselben Koordinaten.
      Vorher flog die Kamera dabei jedes Mal neu — beim Fahrtbegleiter hob das
      ein per „Auf der Karte zeigen" gewaehltes Heranzoomen wieder auf.
    */
    const key = routeKey(points);
    if (key === lastFitRef.current) return;
    lastFitRef.current = key;

    const zoomCap = focusedLegIndex == null ? ROUTE_MAX_ZOOM : LEG_MAX_ZOOM;
    if (cameraRef.current) {
      cameraRef.current.request({ source: "route", kind: "points", points, zoomCap });
    } else {
      fitRoute(map, points, insetsRef.current, zoomCap);
    }
  }, [map, connection, focusedLegIndex, sheetState, options.fit]);

  return {
    apply: (next) => {
      if (!map || !map.getSource(SOURCE_ROUTE)) return;
      applyConnection(map, next);
    },
    applyDimming: (dim) => {
      applyDim(map, dim, paletteFor(layerRef.current));
    },
  };
}
