import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { loadStopsInBounds, STOPS_OVERVIEW_ZOOM } from "../useMapStops";
import { PAN_DEBOUNCE_MS, STOPS_ZOOM } from "../mapLayer";
import { BoundsCache, boundsKey } from "../boundsCache";
import type { MapStop } from "../toMapStops";
import type { MapLang } from "../styles";
import {
  SOURCE_STOPS,
  applyActivePoints,
  applyStops,
} from "./sources";

export interface UseMapStopsOptions {
  /** Wird mit jedem gezeichneten Satz gemeldet (siehe `onStopsChange`). */
  onStopsChange?: (stops: Array<MapStop & { active: boolean }>) => void;
  /** Sprache der Haltestellennamen (EFA liefert uebersetzt). */
  lang: MapLang;
}

export interface MapStopsControls {
  /** Zuletzt gezeichnete Haltestellen — der Stilwechsel setzt sie neu. */
  drawnRef: React.RefObject<MapStop[]>;
  /** Haltestellen nachziehen (nur die `active`-Marke), ohne neu zu laden. */
  refreshMarks: (activeIds: Array<string | null | undefined>) => void;
  /** Aktive Punkte (Start/Ziel/…) in ihre eigene Quelle schreiben. */
  setActivePoints: (stops: MapStop[]) => void;
  /** Alles neu zeichnen, was eine Haltestellen-Lieferung betrifft. */
  applyStopData: (
    stops: MapStop[],
    activeIds: Array<string | null | undefined>,
    activeStops: MapStop[],
  ) => void;
}

/**
 * Haltestellen im Ausschnitt laden — wie in der Leaflet-Variante, nur ohne
 * MarkerCluster-Plugin: die GeoJSON-Quelle clustert selbst.
 *
 * Das fehlte bisher komplett: `activeStops` sind nur Start/Ziel/Zwischenziel
 * aus der Suche, nicht die Haltestellen der Umgebung. Die Karte zeigte
 * deshalb ein leeres Netz (gemessen 05:40: Startbild ohne einen Punkt).
 */
export function useMapStops(
  map: ml.Map | null,
  activeStops: MapStop[],
  activeIds: Array<string | null | undefined>,
  options: UseMapStopsOptions,
): MapStopsControls {
  /** Laufende Haltestellen-Anfrage: nur die letzte Antwort darf zeichnen. */
  const stopsRunRef = useRef(0);
  const stopsTimerRef = useRef<number | undefined>(undefined);
  /*
    Zuletzt geladene Ausschnitte. Ohne ihn war jedes Zurueckwischen ein neuer
    EFA-Aufruf (2–4 s), und solange der lief, stand die Quelle leer — die
    Haltestellen „verschwanden" beim Verschieben (gemeldet 30.10.).
  */
  const stopsCacheRef = useRef<BoundsCache | null>(null);
  if (stopsCacheRef.current === null) stopsCacheRef.current = new BoundsCache();
  /**
   * Zuletzt gezeichnete Haltestellen — nach aussen gemeldet, weil MapLibre sie
   * in WebGL malt und im DOM niemand sie abfragen kann (siehe `onStopsChange`).
   */
  const stopsOutRef = useRef(options.onStopsChange);
  stopsOutRef.current = options.onStopsChange;
  const stopsDrawnRef = useRef<MapStop[]>([]);

  const activeIdsRef = useRef(activeIds);
  activeIdsRef.current = activeIds;
  /*
    Letzter Stand fuer den Nachsetz-Effekt beim Stilwechsel: der laeuft in
    `[]` und darf nicht die Werte vom allerersten Render sehen (dort ist noch
    keine Verbindung da), sondern die aktuellen.
  */
  const activeStopsRef = useRef(activeStops);
  activeStopsRef.current = activeStops;
  /** Sprache der Haltestellennamen (EFA liefert uebersetzt). */
  const langRef = useRef<MapLang>(options.lang);
  langRef.current = options.lang;

  useEffect(() => {
    if (!map) return;

    /**
     * Stand nach aussen melden: dieselben Punkte, die gerade gezeichnet wurden,
     * plus die `active`-Marke — so kann ein Test den erwarteten Punkt anklicken,
     * statt die Karte blind abzurastern.
     */
    const meldeStops = (stops: MapStop[]) => {
      stopsDrawnRef.current = stops;
      const aktiv = new Set(activeIdsRef.current.filter((id): id is string => typeof id === "string" && id !== ""));
      stopsOutRef.current?.(
        stops.map((stop) => ({ ...stop, active: aktiv.size === 0 || aktiv.has(stop.id) })),
      );
    };

    const refresh = () => {
      window.clearTimeout(stopsTimerRef.current);
      stopsTimerRef.current = window.setTimeout(async () => {
        const run = ++stopsRunRef.current;
        const zoom = map.getZoom();
        if (zoom < STOPS_ZOOM) {
          // Ausgezoomt: keine Punkte, sonst steht das ganze Tal voller Kreise.
          applyStops(map, [], activeIdsRef.current);
          meldeStops([]);
          return;
        }
        const b = map.getBounds();
        const bounds = {
          minLat: b.getSouth(),
          minLon: b.getWest(),
          maxLat: b.getNorth(),
          maxLon: b.getEast(),
        };
        const cache = stopsCacheRef.current;
        /*
          Unter z12 ist die Anfrage immer dieselbe (fester Ueberblick); der
          Schluessel darf deshalb nicht an den Bounds haengen. Sonst waere
          jedes Herauszoomen und Verschieben ein Fehltreffer und EFA lieferte
          erneut den ganzen Satz (gemessen 18.12.: 3.536 Pins, 1,3 s).
        */
        const key =
          zoom < STOPS_OVERVIEW_ZOOM
            ? `overview:${langRef.current}`
            : boundsKey(bounds, langRef.current as "de" | "it" | "en");

        /*
          Treffer im Client-Cache: sofort zeichnen, ohne EFA. Das ist der
          Normalfall „hin und zurueck" — vorher lief dort dieselbe 2–4-s-Anfrage
          wie fuer einen wirklich neuen Ausschnitt.
        */
        const cached = cache?.get(key) ?? null;
        if (cached) {
          applyStops(map, cached, activeIdsRef.current);
          applyActivePoints(map, activeStopsRef.current);
          meldeStops(cached);
          return;
        }

        /*
          Kein Treffer: waehrend der Anfrage bleiben die ALTEN Punkte stehen —
          geleert wird erst, wenn ein neuer Satz da ist (`applyStops` unten).
          Ein Fehlschlag leert bewusst NICHT: sonst waere die Karte nach einer
          Zeitueberschreitung leer, bis man erneut verschiebt.
        */
        let next: Awaited<ReturnType<typeof loadStopsInBounds>> | null = null;
        try {
          next = await loadStopsInBounds(bounds, zoom, langRef.current);
        } catch {
          next = null;
        }
        // Ein neuerer Lauf hat uebernommen — diese Antwort ist veraltet.
        if (run !== stopsRunRef.current) return;
        if (!next) return;
        cache?.set(key, next);
        applyStops(map, next, activeIdsRef.current);
        meldeStops(next);
        // Aktive Punkte nachsetzen: in einer eigenen Quelle, damit der Refresh
        // sie nicht mit den Umgebungs-Haltestellen ueberschreibt.
        applyActivePoints(map, activeStopsRef.current);
      }, PAN_DEBOUNCE_MS);
    };

    map.on("moveend", refresh);
    // Erster Lauf, sobald Stil und Quellen stehen.
    if (map.isStyleLoaded()) refresh();
    else map.once("load", refresh);

    return () => {
      map.off("moveend", refresh);
      window.clearTimeout(stopsTimerRef.current);
    };
     
  }, [map]);

  // --- Daten ---------------------------------------------------------------
  useEffect(() => {
    if (!map || !map.getSource(SOURCE_STOPS)) return;
    /*
      Zwei Ziele: die geladenen Haltestellen bekommen nur ihre `active`-Marke
      (Daempfung), die aktiven Punkte ihre eigene Quelle. In einer gemeinsamen
      Quelle ueberschrieb der `moveend`-Refresh die aktiven Punkte.

      Achtung — hier stand `activeStopsRef.current`, der Stand vom LETZTEN
      Render. `applyStops` schreibt damit die GANZE Haltestellenquelle, und der
      Effekt laeuft bei jedem neuen `activeStops`-Array: das sind nur Start,
      Ziel und Zwischenziel aus der Suche, NICHT die Umgebungs-Haltestellen
      (gemeldet 30.10.: „nach 20–30 s verschwinden die anderen Punkte, Ziehen
      holt sie zurueck"). Der 30-s-Takt der Abfahrten aktualisiert `active`
      in `activeIds`, der Effekt schrieb die Quelle neu — und dann waren nur
      noch drei Punkte drin. Jetzt bleibt der geladene Satz stehen
      (`stopsDrawnRef`), dieser Effekt setzt nur die Marken.
    */
    applyStops(map, stopsDrawnRef.current, activeIds);
    applyActivePoints(map, activeStops);
  }, [map, activeStops, activeIds]);

  return {
    drawnRef: stopsDrawnRef,
    refreshMarks: (ids) => {
      if (map && map.getSource(SOURCE_STOPS)) applyStops(map, stopsDrawnRef.current, ids);
    },
    setActivePoints: (stops) => {
      if (map) applyActivePoints(map, stops);
    },
    applyStopData: (stops, ids, aktive) => {
      if (!map) return;
      applyStops(map, stops, ids);
      applyActivePoints(map, aktive);
    },
  };
}
