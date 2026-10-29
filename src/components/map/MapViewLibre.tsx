"use client";

import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { styleFor } from "./styles";
import { LIGHT } from "./styles/palette.generated";
import { legColors, legsToFeatures, endpointsOf, LEG_OUTLINE_COLOR } from "./styles/preview/route";
import { parseCoords } from "@/lib/coords";
import { motKind } from "@/components/ui/mot";
import type { Connection } from "@/domain/connection";
import type { TripRun } from "@/domain/departure";
import type { MapStop } from "./toMapStops";
import type { Layer } from "./mapLayer";

/**
 * MapLibre-Karte — Ersatz fuer die Leaflet-Variante, schrittweise.
 *
 * Warum parallel und nicht als Umbau: die bestehende `MapView` ist live und
 * traegt Popups, Steige, Pane-System und Fokus-Logik in 1600 Zeilen. Ein
 * harter Schnitt waere ein Ausfallrisiko. Diese Komponente deckt die
 * Kernfunktionen ab und wird ueber `NEXT_PUBLIC_MAP_ENGINE=maplibre`
 * eingeschaltet; ohne die Variable bleibt Leaflet aktiv.
 *
 * Was hier schon laeuft:
 *   - alle vier Kartenstile (Protomaps, Palette aus tokens.css)
 *   - Haltestellen aus EFA-Antworten als Cluster, gefaerbt nach Gattung
 *   - Verbindung als Linie je Etappe (Farbe/Strich nach Verkehrsmittel)
 *   - Start/Ziel der Verbindung
 *   - eigener Standort
 *   - Klick auf die freie Karte (lat/lon an den Aufrufer)
 *
 * Was noch fehlt (bewusst, naechster Durchgang):
 *   - Popup-Karte einer Haltestelle (StopPopupCard)
 *   - Steiganzeige einer Haltestelle
 *   - Hervorhebung der Haltestelle im Abfahrtsmodus
 *   - Fokus-/Einpass-Logik mit Insets (fitPadding)
 *   - Fahrspur einer laufenden Fahrt (tripRun)
 * Diese Punkte sind in MIGRATION.md notiert.
 */

export interface MapViewLibreProps {
  /** Haltestellen im aktuellen Ausschnitt (bereits normalisiert). */
  activeStops: MapStop[];
  /** Diese IDs sind Teil der aktiven Suche und werden hervorgehoben. */
  activeIds?: Array<string | null | undefined>;
  /** Zu zeichnende Verbindung. */
  connection?: Connection | null;
  /** Kartenstil. */
  layer?: Layer;
  /** Klick auf die freie Karte. */
  onMapClick?: (point: { lat: number; lon: number }) => void;
  /** Eigener Standort als "lon,lat". */
  userLocation?: string | null;
  className?: string;
}

const SOURCE_STOPS = "stops";
const SOURCE_ROUTE = "route";
const SOURCE_ENDPOINTS = "route-endpoints";
const SOURCE_ME = "me";

/** Radius, den EFA fuer die Haltestellen liefert — hier nicht relevant, die
 *  Punkte kommen fertig vom Aufrufer. */

export function MapViewLibre({
  activeStops,
  activeIds = [],
  connection = null,
  layer = "standard",
  onMapClick,
  userLocation = null,
  className,
}: MapViewLibreProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<ml.Map | null>(null);
  /** Callback in einer Ref: die Karte wird einmal gebaut, der Handler darf
   *  sich trotzdem mit jedem Render aendern. */
  const clickRef = useRef(onMapClick);
  clickRef.current = onMapClick;

  // --- Karte einmal aufbauen ------------------------------------------------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    /*
      MapLibre braucht einen Web Worker.

      Warum als statische Datei: der Next-Build kopiert den Worker NICHT ins
      Bundle, und `new URL("maplibre-gl/dist/...", import.meta.url)` zeigt
      nach dem Build ins Leere — Fehler "Worker failed to load", die Karte
      bleibt dann leer. Die Datei liegt deshalb unter
      `public/maplibre-gl-worker.mjs` (Kopie aus node_modules; bei einem
      maplibre-gl-Update erneuern).

      In der Vite-Vorschau loest Vite die Modul-URL selbst auf — dort faellt
      das Problem nicht auf, in der gebauten App schon.
    */
    if (typeof ml.setWorkerUrl === "function") {
      ml.setWorkerUrl("/maplibre-gl-worker.mjs");
    }

    const MapCtor = (ml as unknown as { Map: typeof ml.Map }).Map;
    const map = new MapCtor({
      container: containerRef.current,
      style: styleFor(layer),
      center: [11.3548, 46.4983],
      zoom: 13,
      attributionControl: { compact: true },
    });
    mapRef.current = map;

    map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-right");

    map.on("click", (e) => {
      clickRef.current?.({ lat: e.lngLat.lat, lon: e.lngLat.lng });
    });

    map.on("load", () => {
      map.addSource(SOURCE_STOPS, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
        cluster: true,
        clusterRadius: 44,
        clusterMaxZoom: 15,
        clusterProperties: {
          trains: ["+", ["case", ["==", ["get", "kind"], "train"], 1, 0]],
          buses: ["+", ["case", ["==", ["get", "kind"], "bus"], 1, 0]],
          cables: ["+", ["case", ["==", ["get", "kind"], "cableway"], 1, 0]],
        },
      });
      map.addSource(SOURCE_ROUTE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource(SOURCE_ENDPOINTS, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource(SOURCE_ME, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      addLayers(map);
      // Startwerte setzen, die vor `load` eingetroffen sind.
      applyStops(map, activeStops, activeIds);
      applyConnection(map, connection);
      applyMe(map, userLocation);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Stilwechsel ----------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!map.isStyleLoaded()) return;
    if (map.getStyle()?.name === layer) return;

    map.setStyle(styleFor(layer));
    /*
      setStyle raeumt ALLE Quellen und Layer weg. Deshalb danach alles neu
      aufbauen und die aktuellen Daten erneut setzen — sonst ist die Karte
      nach einem Stilwechsel leer.
    */
    map.once("styledata", () => {
      addLayers(map);
      applyStops(map, activeStops, activeIds);
      applyConnection(map, connection);
      applyMe(map, userLocation);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer]);

  // --- Daten ---------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_STOPS)) return;
    applyStops(map, activeStops, activeIds);
  }, [activeStops, activeIds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_ROUTE)) return;
    applyConnection(map, connection);
  }, [connection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_ME)) return;
    applyMe(map, userLocation);
  }, [userLocation]);

  return <div ref={containerRef} className={className} style={{ position: "absolute", inset: 0 }} />;
}

// ---------------------------------------------------------------------------

/** Layer einmal anlegen; idempotent, damit ein Stilwechsel sie neu bauen kann. */
function addLayers(map: ml.Map) {
  // Haltestellen: Cluster-Kreis, Zahl, Einzelpunkt, Beschriftung ab z15.
  if (!map.getLayer("stops-cluster")) {
    map.addLayer({
      id: "stops-cluster",
      type: "circle",
      source: SOURCE_STOPS,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "rgba(13, 122, 172, 0.18)",
        "circle-stroke-color": LIGHT.stop,
        "circle-stroke-width": 2,
        "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26, 200, 32],
      },
    });
    map.addLayer({
      id: "stops-cluster-count",
      type: "symbol",
      source: SOURCE_STOPS,
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["get", "point_count_abbreviated"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 12,
      },
      paint: { "text-color": LIGHT.stop },
    });
  }

  if (!map.getLayer("stops-point")) {
    map.addLayer({
      id: "stops-point",
      type: "circle",
      source: SOURCE_STOPS,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 4, 17, 7],
        "circle-color": [
          "case",
          ["get", "active"],
          LIGHT.stop,
          LIGHT.stopMuted,
        ],
        "circle-stroke-color": LIGHT.pinStroke,
        "circle-stroke-width": 1.5,
        "circle-opacity": ["case", ["get", "active"], 1, 0.55],
      },
    });
    map.addLayer({
      id: "stops-label",
      type: "symbol",
      source: SOURCE_STOPS,
      filter: ["!", ["has", "point_count"]],
      minzoom: 15,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-offset": [0, 1.1],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: { "text-color": LIGHT.label, "text-halo-color": LIGHT.labelHalo, "text-halo-width": 1.4 },
    });
  }

  // Route: weisse Umrandung, dann die farbige Linie je Gattung.
  const colors = legColors(false);
  if (!map.getLayer("route-outline")) {
    map.addLayer({
      id: "route-outline",
      type: "line",
      source: SOURCE_ROUTE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": LEG_OUTLINE_COLOR,
        "line-width": ["interpolate", ["linear"], ["zoom"], 9, 3, 12, 4.2, 14, 6.4, 17, 9],
        "line-opacity": 0.9,
      },
    });
    map.addLayer({
      id: "route-line",
      type: "line",
      source: SOURCE_ROUTE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": [
          "match",
          ["get", "kind"],
          "train", colors.train,
          "bus", colors.bus,
          "cableway", colors.cableway,
          "replacement", colors.replacement,
          "walk", colors.walk,
          colors.bus,
        ],
        "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.6, 12, 2.4, 14, 4, 17, 6],
        "line-opacity": 0.9,
        "line-dasharray": [
          "case",
          ["==", ["get", "kind"], "walk"],
          ["literal", [1, 4]],
          ["literal", [1, 0]],
        ],
      },
    });
    map.addLayer({
      id: "route-endpoints",
      type: "circle",
      source: SOURCE_ENDPOINTS,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 5, 14, 8, 17, 11],
        "circle-color": LIGHT.pinSurface,
        "circle-stroke-color": colors.train,
        "circle-stroke-width": 3,
      },
    });
  }

  // Eigener Standort: heller Ring, immer sichtbar.
  if (!map.getLayer("me")) {
    map.addLayer({
      id: "me",
      type: "circle",
      source: SOURCE_ME,
      paint: {
        "circle-radius": 7,
        "circle-color": LIGHT.stop,
        "circle-stroke-color": LIGHT.pinStroke,
        "circle-stroke-width": 3,
      },
    });
  }
}

function applyStops(
  map: ml.Map,
  stops: MapStop[],
  activeIds: Array<string | null | undefined>,
) {
  const src = map.getSource(SOURCE_STOPS) as { setData?: (d: unknown) => void } | undefined;
  const active = new Set(activeIds.filter((id): id is string => typeof id === "string" && id !== ""));
  src?.setData?.({
    type: "FeatureCollection",
    features: stops.map((s) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] },
      properties: {
        id: s.id,
        name: s.name,
        kind: motKind(s.mot),
        active: active.size === 0 || active.has(s.id),
      },
    })),
  });
}

function applyConnection(map: ml.Map, connection: Connection | null) {
  const lineSrc = map.getSource(SOURCE_ROUTE) as { setData?: (d: unknown) => void } | undefined;
  const endSrc = map.getSource(SOURCE_ENDPOINTS) as { setData?: (d: unknown) => void } | undefined;

  if (!connection) {
    lineSrc?.setData?.({ type: "FeatureCollection", features: [] });
    endSrc?.setData?.({ type: "FeatureCollection", features: [] });
    return;
  }

  const features = legsToFeatures(connection);
  lineSrc?.setData?.({ type: "FeatureCollection", features });
  endSrc?.setData?.({ type: "FeatureCollection", features: endpointsOf(features) });
}

function applyMe(map: ml.Map, userLocation: string | null) {
  const src = map.getSource(SOURCE_ME) as { setData?: (d: unknown) => void } | undefined;
  const coords = parseCoords(userLocation);
  src?.setData?.({
    type: "FeatureCollection",
    features: coords
      ? [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [coords.lon, coords.lat] },
            properties: {},
          },
        ]
      : [],
  });
}

/** TripRun ist fuer den naechsten Durchgang reserviert (Fahrspur). */
export type { TripRun };
