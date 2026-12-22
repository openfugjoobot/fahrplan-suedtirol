"use client";

import { useEffect, useRef, useState } from "react";
import * as ml from "maplibre-gl";

import { styleFor } from "@/components/map/styles";
import { legColors, LEG_OUTLINE_COLOR } from "@/components/map/styles/preview/route";
import { demoRouteHolen, type DemoRoute } from "./demoRoute";
import { useLocale, useT } from "@/i18n/provider";
import type { MapLang } from "@/components/map/styles";
import type { Layer } from "@/components/map/mapLayer";
import { addStopLayers, paletteFor, stopsSourceSpec } from "@/components/map/stopsLayers";
import { hideMapFurniture } from "@/components/map/mapA11y";
import { toMapStops } from "@/components/map/toMapStops";

/*
  Die Vorschau laedt erst ab z11: sie holt nur einen 25-km-Kreis um Bozen, und
  bei kleinerem Zoom waere das ein einzelner Punkt in der Bildmitte. Die
  Fahrplanauskunft hat dafuer den festen Ueberblick (siehe `useMapStops`).
*/
const PREVIEW_STOPS_ZOOM = 11;

/**
 * Kartenvorschau auf der Landing Page — dieselbe Karte wie in der
 * Fahrplanauskunft, nur ohne Aktionen.
 *
 * Aufbau bewusst NICHT nachgebaut: Quelle (`stopsSourceSpec`), Layer
 * (`addStopLayers`), Palette (`paletteFor`) und Stil (`styleFor`) kommen aus
 * `MapView`. Zwei Bauweisen derselben Sache laufen immer auseinander — die
 * Vorschau hatte am 31.10. als eigene Kopie schon keine Cluster und keine
 * Beschriftung.
 *
 * Bedienung: Ziehen und Zoomen an. Klicks, Doppelklick, Tastatur, Rollen und
 * Drehen aus — niemand soll hier versehentlich einen Kartenpunkt setzen.
 * Beim Verschieben und Zoomen werden die Haltestellen nachgeladen, wie in der
 * App.
 */
export function MapPreview() {
  const t = useT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const locale = useLocale();

  /* Erst im Browser zeichnen: ohne WebGL bleibt der Rahmen leer, statt die
     ganze Landing Page mit „WebGL2 is required" abzubrechen. */
  const [bereit, setBereit] = useState(false);
  useEffect(() => setBereit(true), []);
  /*
    Meldet, wenn der Stil steht. Bis dahin zeigt der Rahmen einen Hinweis statt
    einer leeren Flaeche — im Review (07.12.) stand die Karte nach 2,5 s noch
    weiss da, ohne dass jemand wusste, ob noch etwas kommt.
  */
  const [geladen, setGeladen] = useState(false);

  /* Dunkelzustand vom `<html>` — dieselbe Quelle wie Marke und App-Schalter. */
  const [dunkel, setDunkel] = useState(false);
  useEffect(() => {
    const lesen = () => setDunkel(document.documentElement.dataset.theme === "dark");
    lesen();
    const beobachter = new MutationObserver(lesen);
    beobachter.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => beobachter.disconnect();
  }, []);

  const mapRef = useRef<ml.Map | null>(null);
  /*
    Zuletzt geholte Beispielverbindung. Als Ref, weil der Kartenaufbau in einem
    eigenen Effekt läuft: kommt die Antwort vor `load`, muss der Aufbau sie
    nachziehen (dasselbe Muster wie `latestData` in der App).
  */
  const demoRouteRef = useRef<DemoRoute | null>(null);
  /* Einmal je Sprache holen; bei jedem Seitenaufruf ist es ohnehin neu. */
  useEffect(() => {
    let abbruch = false;
    void demoRouteHolen(locale).then((route) => {
      if (abbruch) return;
      demoRouteRef.current = route;
      const map = mapRef.current;
      if (map) demoRouteZeichnen(map, dunkel ? "contrast" : "standard", route);
    });
    return () => {
      abbruch = true;
    };
  }, [locale, dunkel]);

  useEffect(() => {
    if (!bereit || !containerRef.current) return;

    /* Derselbe Worker wie in `MapView`: der Next-Build kopiert ihn nicht. */
    if (typeof ml.setWorkerUrl === "function") {
      ml.setWorkerUrl("/maplibre-gl-worker.mjs");
    }

    const stil: Layer = dunkel ? "contrast" : "standard";
    const MapCtor = (ml as unknown as { Map: typeof ml.Map }).Map;
    let map: ml.Map;
    try {
      map = new MapCtor({
        container: containerRef.current,
        style: styleFor(stil, locale as MapLang),
        center: [11.3548, 46.4983],
        zoom: 15,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        keyboard: false,
        doubleClickZoom: false,
        boxZoom: false,
        rollEnabled: false,
        attributionControl: { compact: true },
      });
    } catch {
      /* Kein WebGL: nichts zeichnen, der Rahmen bleibt leer. */
      return;
    }

    map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
    // Die Vorschau ist ein Bild der Karte: Maßstab, Logo und Zoomknöpfe
    // sollen Screenreader nicht vorlesen.
    hideMapFurniture(map);

    const meldeGeladen = () => setGeladen(true);
    if (map.isStyleLoaded()) meldeGeladen();
    else map.once("load", meldeGeladen);

    /** Haltestellen im sichtbaren Ausschnitt holen und in die Quelle legen. */
    const nachladen = async () => {
      if (map.getZoom() < PREVIEW_STOPS_ZOOM) return;
      const b = map.getBounds();
      const lat = (b.getSouth() + b.getNorth()) / 2;
      const lon = (b.getWest() + b.getEast()) / 2;
      /* Radius aus der Diagonale: deckt den Ausschnitt, ohne das halbe Land zu
         laden — dieselbe Groessenordnung wie `radiusForBounds` in der App. */
      const dLat = (b.getNorth() - b.getSouth()) * 111_320;
      const dLon = (b.getEast() - b.getWest()) * 111_320 * Math.cos((lat * Math.PI) / 180);
      const radius = Math.round(Math.min(25_000, Math.max(1_500, Math.hypot(dLat, dLon) / 2 * 1.25)));
      try {
        const antwort = await fetch(
          `/api/map-pins?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&radius=${radius}&locale=${locale}`,
        );
        if (!antwort.ok) return;
        const body = (await antwort.json()) as { pins?: Parameters<typeof toMapStops>[0] };
        const stops = toMapStops(body.pins ?? []);
        const quelle = map.getSource("stops") as { setData?: (d: unknown) => void } | undefined;
        quelle?.setData?.({
          type: "FeatureCollection",
          features: stops.map((s) => ({
            type: "Feature" as const,
            geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] },
            properties: { id: s.id, name: s.name, kind: s.mot, lat: s.lat, lon: s.lon, active: true },
          })),
        });
      } catch {
        /* Ohne Haltestellen bleibt der Stadtplan — kein Grund fuer eine
           Fehlermeldung auf der Landing Page. */
      }
    };

    const aufbauen = () => {
      if (!map.getSource("stops")) map.addSource("stops", stopsSourceSpec());
      addStopLayers(map, paletteFor(stil));
      /* Die Beispielverbindung liegt UEBER den Haltestellen (wie in der App),
         damit die Linie nicht hinter Punkten verschwindet. */
      demoRouteZeichnen(map, stil, demoRouteRef.current);
      void nachladen();
    };

    if (map.isStyleLoaded()) aufbauen();
    else map.once("load", aufbauen);

    /* Nachladen beim Verschieben und Zoomen — wie in der App, ohne Entprellung
       reicht hier: die Karte ist eine Vorschau, kein Werkzeug. */
    map.on("moveend", () => void nachladen());

    mapRef.current = map;
    return () => {
      map.off("moveend", nachladen);
      map.remove();
      mapRef.current = null;
    };
    // `dunkel` bewusst NICHT dabei: Stilwechsel macht der eigene Effekt unten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bereit, locale]);

  /*
    Theme-Wechsel: nur den Stil tauschen, nicht die Karte neu bauen — sonst
    spraenge die Vorschau zurueck auf Bozen. `setStyle` raeumt Quellen und Layer
    weg, deshalb danach neu aufbauen und die Haltestellen sofort nachladen.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const stil: Layer = dunkel ? "contrast" : "standard";
    if (map.getStyle()?.name === stil) return;
    map.setStyle(styleFor(stil, locale as MapLang));
    map.once("styledata", () => {
      if (!map.getSource("stops")) map.addSource("stops", stopsSourceSpec());
      addStopLayers(map, paletteFor(stil));
      demoRouteZeichnen(map, stil, demoRouteRef.current);
      map.fire("moveend");
    });
  }, [dunkel, locale]);

  return (
    <>
      {/*
        Ladezustand in der Sprache der App: die Routenlinie aus dem Hero als
        Platzhalter, darunter ein Status. Verschwindet, sobald der Stil steht —
        die Karte selbst bleibt darunter unveraendert.
      */}
      {!geladen ? (
        <div className="fp-landing__mapLoading" role="status" aria-live="polite">
          <span className="fp-mapMotif" aria-hidden="true">
            <span className="fp-mapMotif__line" />
            <span className="fp-mapMotif__dot" style={{ left: "0%" }} />
            <span className="fp-mapMotif__dot" style={{ left: "50%" }} />
            <span className="fp-mapMotif__dot" style={{ left: "100%" }} />
          </span>
          <span className="fp-landing__mapLoadingText">{t("map.loading")}</span>
        </div>
      ) : null}
    <div
      ref={containerRef}
      className="fp-landing__map"
      role="region"
      aria-label={t("landing.mapPreview")}
    />
    </>
  );
}

/** Quelle und Layer-IDs der Beispielverbindung — eigenes Paar, nicht `route`
    der App, damit sich beide Karten nicht in die Quere kommen. */
const DEMO_SOURCE = "landing-demo-route";

/**
 * Zeichnet die Beispielverbindung (oder räumt sie weg).
 *
 * Farbe und Breite kommen aus derselben Quelle wie in der App
 * (`legColors`, `LEG_OUTLINE_COLOR`): eine weiße Umrandung, darüber die
 * farbige Linie. Zwei Bauweisen derselben Sache laufen immer auseinander —
 * die Linie auf der Landing Page soll aussehen wie die in der Auskunft.
 *
 * Bedienung bleibt unberührt: hier wird nur gezeichnet. Klicks, Popups und
 * Auswahl gibt es auf dieser Karte weiterhin nicht.
 */
function demoRouteZeichnen(map: ml.Map, stil: Layer, route: DemoRoute | null): void {
  if (!map.getStyle()) return;
  const colors = legColors(stil === "contrast");

  if (!map.getSource(DEMO_SOURCE)) {
    map.addSource(DEMO_SOURCE, { type: "geojson", data: EMPTY });
  }

  if (!map.getLayer("landing-demo-outline")) {
    map.addLayer({
      id: "landing-demo-outline",
      type: "line",
      source: DEMO_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": LEG_OUTLINE_COLOR,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 5.5, 14, 8.6, 17, 12],
        "line-opacity": 0.9,
      },
    });
  }
  if (!map.getLayer("landing-demo-line")) {
    map.addLayer({
      id: "landing-demo-line",
      type: "line",
      source: DEMO_SOURCE,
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
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3.2, 14, 5.8, 17, 8.4],
        "line-opacity": 0.9,
      },
    });
  }

  /* Punkte an Start und Ziel: ohne sie endet die Linie im Nichts. */
  if (!map.getLayer("landing-demo-ends")) {
    const [start, ziel] = routeEnden(route);
    map.addSource("landing-demo-ends", {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: start && ziel
          ? [
              { type: "Feature", geometry: { type: "Point", coordinates: start }, properties: {} },
              { type: "Feature", geometry: { type: "Point", coordinates: ziel }, properties: {} },
            ]
          : [],
      },
    });
    map.addLayer({
      id: "landing-demo-ends",
      type: "circle",
      source: "landing-demo-ends",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 4, 14, 6, 17, 8],
        "circle-color": LEG_OUTLINE_COLOR,
        "circle-stroke-color": colors.bus,
        "circle-stroke-width": 3,
      },
    });
  }

  const quelle = map.getSource(DEMO_SOURCE) as { setData?: (d: unknown) => void } | undefined;
  quelle?.setData?.(route ?? EMPTY);

  const enden = map.getSource("landing-demo-ends") as { setData?: (d: unknown) => void } | undefined;
  const [start, ziel] = routeEnden(route);
  enden?.setData?.({
    type: "FeatureCollection",
    features:
      start && ziel
        ? [
            { type: "Feature", geometry: { type: "Point", coordinates: start }, properties: {} },
            { type: "Feature", geometry: { type: "Point", coordinates: ziel }, properties: {} },
          ]
        : [],
  });

  /*
    Ausschnitt auf die Linie legen — aber nur EINMAL. Sonst springt die Karte
    bei jedem Theme-Wechsel und jeder neuen Antwort zurueck nach Bozen,
    waehrend der Nutzer gerade woanders hinschaut. Die Markierung sitzt am
    Map-Objekt, nicht am React-Ref: sie muss einen Stilwechsel ueberleben.
  */
  if (route && start && ziel && !(map as unknown as { _demoPadded?: boolean })._demoPadded) {
    (map as unknown as { _demoPadded?: boolean })._demoPadded = true;
    map.fitBounds(
      [
        [Math.min(start[0], ziel[0]), Math.min(start[1], ziel[1])],
        [Math.max(start[0], ziel[0]), Math.max(start[1], ziel[1])],
      ],
      { padding: 48, duration: 0, maxZoom: 15.5 },
    );
  }
}

const EMPTY = { type: "FeatureCollection" as const, features: [] };

/** Erster und letzter Punkt der Linie — `null`, solange keine da ist. */
function routeEnden(
  route: DemoRoute | null,
): [[number, number] | null, [number, number] | null] {
  const coords = route?.features[0]?.geometry.coordinates;
  if (!coords || coords.length < 2) return [null, null];
  const anfang = coords[0];
  const ende = coords[coords.length - 1];
  return [anfang ?? null, ende ?? null];
}
