import { useEffect, useRef, type RefObject } from "react";
import * as ml from "maplibre-gl";

import { styleFor, type MapLang } from "../styles";
import { hideMapFurniture } from "../mapA11y";
import type { CenterOn } from "./useMapFocus";
import type { Layer } from "../mapLayer";

export interface MapInstanceOptions {
  /** Stil der Karte beim Aufbau. */
  layer: Layer;
  /** Sprache der Kartenbeschriftung (de/it/en). */
  lang?: MapLang;
  /**
   * Nach dem Aufbau — der Aufrufer bekommt das MapLibre-Objekt (Fahrzeug-
   * schicht haengt daran).
   */
  onMapReady?: (map: ml.Map) => void;
  /** Meldet die Drehung nach einer Geste (Knopf „nach Norden"). */
  onBearingChange?: (bearing: number) => void;
  /**
   * Zentrieren von aussen (Fahrzeugschicht) — dieselbe Rechnung mit denselben
   * Insets wie ein Haltestellen-Tipp. Bekommt die Karte als `map.centerOn`.
   */
  centerOn?: (target: CenterOn) => void;
  /** Startwerte, die vor `load` eingetroffen sind (siehe Aufrufer). */
  onLoad?: (map: ml.Map) => void;
}

export interface MapInstance {
  containerRef: RefObject<HTMLDivElement | null>;
  /** MapLibre-Objekt, sobald die Karte steht. */
  map: ml.Map | null;
  /** Wahr, sobald der Stil geladen ist; danach bleibt es wahr. */
  ready: boolean;
}

/**
 * Karte einmal aufbauen, Stilwechsel anstossen und wieder abbauen.
 *
 * Der Aufbau laeuft EINMAL (`[]`), alle Aenderungen danach gehen ueber
 * Effekte der anderen Hooks. Aus dem frueheren Monolithen uebernommen: der
 * Grund, warum hier alles in Refs steht, ist genau dieser eine Aufbau —
 * Handler duerfen trotzdem den aktuellen Stand sehen.
 */
export function useMapInstance(
  layer: Layer,
  options: Omit<MapInstanceOptions, "layer"> = {},
): MapInstance {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<ml.Map | null>(null);
  const readyRef = useRef(false);

  /** Callbacks in Refs: die Karte wird einmal gebaut, der Handler darf sich
   *  trotzdem mit jedem Render aendern. */
  const onMapReadyRef = useRef(options.onMapReady);
  onMapReadyRef.current = options.onMapReady;
  const bearingChangeRef = useRef(options.onBearingChange);
  bearingChangeRef.current = options.onBearingChange;
  const centerOnRef = useRef(options.centerOn);
  centerOnRef.current = options.centerOn;
  const onLoadRef = useRef(options.onLoad);
  onLoadRef.current = options.onLoad;
  /** Stil beim Aufbau — ein spaeterer Wechsel kommt ueber `setStyle`. */
  const layerRef = useRef<Layer>(layer);
  layerRef.current = layer;
  const langRef = useRef<MapLang>(options.lang ?? "de");
  langRef.current = options.lang ?? "de";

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
      style: styleFor(layerRef.current, langRef.current),
      center: [11.3548, 46.4983],
      zoom: 13,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    // Debug-Handle wie `window.__cam`: im WebGL lässt sich sonst nicht prüfen,
    // ob eine Quelle Daten hat oder ein Layer existiert.
    (window as unknown as { __map?: ml.Map }).__map = map;
    // Zentrieren auch fuer die Fahrzeugschicht erreichbar machen.
    Object.defineProperty(map, "centerOn", {
      value: (target: CenterOn) => centerOnRef.current?.(target),
      configurable: true,
    });
    onMapReadyRef.current?.(map);

    /*
      Nur der Massstab bleibt bei MapLibre (unten links, damit die eigene
      Karten-Navigation rechts ihren Platz behaelt). Die Zoom-, Nord- und
      Standort-Knoepfe sitzen als eigene Reihe ueber ihm (`AppShell`), damit
      sie mobil mit dem unteren Sheet verschwinden koennen und auf dem Desktop
      immer unten rechts stehen (Wunsch 19.12.).
    */
    map.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-left");
    // Maßstab, Attribution und eingebaute Kartenknöpfe nicht vorlesen.
    hideMapFurniture(map);

    /*
      Drehung melden: nach einer Geste steht die Karte schief, und der Knopf
      "nach Norden" soll sie zurueckholen koennen. Ohne diese Meldung bliebe
      der Zustand im Aufrufer auf 0 und der Knopf taete nichts.
    */
    const onRotateEnd = () => {
      bearingChangeRef.current?.(Math.round(map.getBearing()));
    };
    map.on("rotateend", onRotateEnd);

    let abgemeldet = false;
    const markReady = () => {
      if (abgemeldet) return;
      readyRef.current = true;
      onLoadRef.current?.(map);
    };
    map.on("load", markReady);

    return () => {
      abgemeldet = true;
      map.off("rotateend", onRotateEnd);
      map.off("load", markReady);
      readyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
     
  }, []);

  return {
    containerRef,
    get map() {
      return mapRef.current;
    },
    get ready() {
      return readyRef.current;
    },
  };
}
