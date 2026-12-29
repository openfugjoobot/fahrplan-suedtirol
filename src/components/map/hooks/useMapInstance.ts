import { useEffect, useRef, type RefObject } from "react";
import * as ml from "maplibre-gl";

import { styleFor, type MapLang } from "../styles";
import { registerMapProtocol } from "../styles/pmtiles";
import { hideMapFurniture } from "../mapA11y";
import type { CenterOn } from "./useMapFocus";
import type { Layer } from "../mapLayer";

export interface MapInstanceOptions {
  /** Stil der Karte beim Aufbau. */
  layer: Layer;
  /** Sprache der Kartenbeschriftung (de/it/en). */
  lang?: MapLang;
  /**
   * Beschriftung der MapLibre-Controls (`mapUiLocale`). Muss beim Bau der Karte
   * mitgegeben werden: gelesen wird sie nur im Konstruktor.
   */
  locale?: Record<string, string>;
  /**
   * Nach dem Aufbau — der Aufrufer bekommt das MapLibre-Objekt (Fahrzeug-
   * schicht haengt daran).
   */
  onMapReady?: (map: ml.Map) => void;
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
  const centerOnRef = useRef(options.centerOn);
  centerOnRef.current = options.centerOn;
  const onLoadRef = useRef(options.onLoad);
  onLoadRef.current = options.onLoad;
  /** Stil beim Aufbau — ein spaeterer Wechsel kommt ueber `setStyle`. */
  const layerRef = useRef<Layer>(layer);
  layerRef.current = layer;
  const langRef = useRef<MapLang>(options.lang ?? "de");
  langRef.current = options.lang ?? "de";
  const localeRef = useRef(options.locale);
  localeRef.current = options.locale;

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

    /*
      `pmtiles://` anmelden, bevor der Stil gebaut wird: ohne den Handler
      scheitert die Kachelquelle, und MapLibre meldet trotzdem „style loaded“.
    */
    registerMapProtocol();

    const MapCtor = (ml as unknown as { Map: typeof ml.Map }).Map;
    const map = new MapCtor({
      container: containerRef.current,
      style: styleFor(layerRef.current, langRef.current),
      center: [11.3548, 46.4983],
      zoom: 13,
      attributionControl: { compact: true },
      locale: localeRef.current,
    });
    mapRef.current = map;
    // Debug-Handle wie `window.__cam`: im WebGL lässt sich sonst nicht prüfen,
    // ob eine Quelle Daten hat oder ein Layer existiert.
    (window as unknown as { __map?: ml.Map }).__map = map;

    /*
      Fehler der Karte nicht verschlucken. Laedt eine Quelle nicht — Kacheln,
      Glyphen, Sprite —, bleiben Flaechen und Beschriftung leer, und MapLibre
      meldet das ausschliesslich als Event. Ohne diese Zeile sieht das aus wie
      ein Stilfehler, und die Konsole bleibt still (genau dieser Fall beim
      Umstieg auf die eigenen Kacheln).
    */
    map.on("error", (ereignis) => {
      console.error("[karte]", ereignis.error.message);
    });
    // Zentrieren auch fuer die Fahrzeugschicht erreichbar machen.
    Object.defineProperty(map, "centerOn", {
      value: (target: CenterOn) => centerOnRef.current?.(target),
      configurable: true,
    });
    onMapReadyRef.current?.(map);

    /*
      Nur der Massstab bleibt hier; Zoom, Kompass und Standort kommen als
      MapLibre-eigene Controls dazu (`useMapControls`, unten rechts). Der
      Massstab sitzt links, damit die Knopfreihe rechts ihren Platz behaelt.
    */
    map.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-left");
    // Maßstab und Attribution nicht vorlesen (siehe `mapA11y`).
    hideMapFurniture(map);

    let abgemeldet = false;
    const markReady = () => {
      if (abgemeldet) return;
      readyRef.current = true;
      onLoadRef.current?.(map);
    };
    map.on("load", markReady);

    return () => {
      abgemeldet = true;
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
