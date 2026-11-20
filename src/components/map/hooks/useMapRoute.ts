import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import {
  connectionPoints,
  fitRoute,
  legPoints,
  shouldRefitOnInsets,
  type CameraInsets,
  ROUTE_MAX_ZOOM,
  LEG_MAX_ZOOM,
} from "../libreCamera";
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
  /**
   * Insets des sichtbaren Feldes. Nur die Startwerte: beim Einpassen wird
   * direkt gelesen, damit die Werte nach der Sheet-Animation stimmen
   * (`insets` ist der Stand dieses Renders, siehe Aufrufer).
   */
  insets: CameraInsets;
}

export interface MapRouteControls {
  /** Verbindung schreiben, wenn die Quellen stehen (Stilwechsel). */
  apply: (connection: Connection | null) => void;
  /** Daempfung nachziehen (Stilwechsel baut Layer mit Originalwerten). */
  applyDimming: (dim: boolean) => void;
}

/**
 * Haltestellen und Cluster daempfen, solange eine Route gezeigt wird.
 *
 * In Leaflet lag dafuer `fp-dimmed` auf dem `markerPane` (CSS
 * `grayscale(0.75) opacity(0.45)`); MapLibre kennt keine Panes, deshalb hier
 * die Layer-Paint-Werte umschalten.
 *
 * Gedämpft werden genau die Elemente, die NICHT zur gezeigten Fahrt gehoeren:
 * alle Haltestellen (`stops-point`, `stops-cluster`) und ihre Beschriftung.
 * Die Halte der Route selbst liegen in `route-stops`/`route-run-stops` und
 * bleiben unveraendert.
 *
 * Als eigene Funktion, weil sie an ZWEI Stellen laufen muss: beim Wechsel der
 * Verbindung und nach jedem Stilwechsel. `setStyle` baut alle Layer neu mit
 * den Originalwerten — ohne zweiten Aufruf war die Daempfung nach einem
 * Kartenwechsel wieder weg (gemeldet 29.10.).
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
            "train", stopsColors.train,
            "bus", stopsColors.bus,
            "cableway", stopsColors.cableway,
            "replacement", stopsColors.replacement,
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
 */
export function useMapRoute(
  map: ml.Map | null,
  connection: Connection | null,
  focusedLegIndex: number | null,
  sheetState: "list" | "detail" | null,
  options: UseMapRouteOptions,
): MapRouteControls {
  /** Insets, auf die zuletzt wirklich eingepasst wurde (Vergleichsbasis). */
  const lastFitInsetsRef = useRef<CameraInsets | null>(null);
  /** Welche Verbindung/Etappe zuletzt eingepasst wurde (siehe Routen-Effekt). */
  const lastFitSubjectRef = useRef<string | null>(null);

  const connectionRef = useRef(connection);
  connectionRef.current = connection;
  const layerRef = useRef(options.layer);
  layerRef.current = options.layer;
  const tripRunRef = useRef(options.tripRunActive);
  tripRunRef.current = options.tripRunActive;
  const insetsRef = useRef(options.insets);
  insetsRef.current = options.insets;

  useEffect(() => {
    if (!map || !map.getSource(SOURCE_ROUTE)) return;
    applyConnection(map, connection);
  }, [map, connection]);

  /*
    Haltestellen und Cluster daempfen, solange eine Route gezeigt wird: der
    Blick soll auf der Linie liegen. `layer` gehoert dazu: die Palette haengt
    am Stil (hell/dunkel).
  */
  useEffect(() => {
    applyDim(map, Boolean(connection) || options.tripRunActive, paletteFor(options.layer));
  }, [map, connection, options.tripRunActive, options.layer]);

  /*
    Etappen-Fokus: auf den gewaehlten Abschnitt zoomen, sonst auf die ganze
    Route. Ersetzt den Leaflet-Effekt, der dieselbe Rechnung mit `fitPadding`
    machte — die Formel steht jetzt in `libreCamera`.
  */
  useEffect(() => {
    if (!map || !connection) return;

    /*
      Der Fokus laeuft nur im Detail: die Liste zeigt die Route als Vorschau
      und hat keinen Platz dafuer. Ohne diese Sperre riss die Kamera beim
      Zurueckgehen aus dem Detail erneut auf die Route auf.
    */
    if (sheetState !== "detail") return;

    const points =
      focusedLegIndex == null
        ? connectionPoints(connection)
        : legPoints(connection, focusedLegIndex);
    if (points.length === 0) return;

    /*
      Die Insets sind im Dep-Array, weil das Sheet beim Start der Suche noch
      klein ist und erst danach aufgezogen wird. Nachgezogen wird nur, wenn ein
      Rand wirklich gewandert ist — sonst flog die Karte bei jeder Bewegung.

      Und gemessen (29.10.): kurz nach dem Umschalten meldet das Sheet noch
      einen Zwischenstand (Inset 524), 400 ms spaeter den Endstand (508).
      Auf den Zwischenstand eingepasst wirkt die Route schief — deshalb erst
      warten, dann EINMAL mit dem dann gueltigen Rand einpassen.
    */
    const usedInsets = {
      left: insetsRef.current.left,
      top: insetsRef.current.top,
      bottom: insetsRef.current.bottom,
    };
    /*
      Der Schluessel enthaelt die Route selbst, nicht nur ihre Laenge: sonst
      galt „schon eingepasst", sobald zwei Verbindungen gleich viele Etappen
      hatten — und die Kamera blieb beim Wechsel auf der alten stehen
      (gemessen 30.10.). Abfahrt und Ankunft unterscheiden zwei Verbindungen
      zuverlaessig.
    */
    const subject = `${connection.depart ?? ""}-${connection.arrive ?? ""}:${focusedLegIndex ?? "all"}:${connection.legs?.length ?? 0}`;
    const vorher = lastFitInsetsRef.current;
    const schonEingepasst = lastFitSubjectRef.current === subject && vorher != null;
    if (schonEingepasst && !shouldRefitOnInsets(vorher, usedInsets)) return;

    const timer = window.setTimeout(() => {
      /* Erst JETZT lesen: `setTimeout` haelt die Werte des Renders fest, der
         Timer laeuft aber nach der Sheet-Animation. */
      const final = {
        left: insetsRef.current.left,
        top: insetsRef.current.top,
        bottom: insetsRef.current.bottom,
      };
      if (schonEingepasst && vorher && !shouldRefitOnInsets(vorher, final)) return;
      lastFitSubjectRef.current = subject;
      lastFitInsetsRef.current = final;
      fitRoute(map, points, final, focusedLegIndex == null ? ROUTE_MAX_ZOOM : LEG_MAX_ZOOM);
    }, schonEingepasst ? 600 : 350);

    return () => window.clearTimeout(timer);
     
  }, [map, connection, focusedLegIndex, options.insets.left, options.insets.top, options.insets.bottom, sheetState]);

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
