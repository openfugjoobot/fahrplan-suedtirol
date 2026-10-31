"use client";

import { useEffect, useRef, useState } from "react";
import * as ml from "maplibre-gl";

import { styleFor } from "@/components/map/styles";
import { useLocale } from "@/i18n/provider";
import type { MapLang } from "@/components/map/styles";
import type { Layer } from "@/components/map/mapLayer";
import { addStopLayers, paletteFor, stopsSourceSpec } from "@/components/map/stopsLayers";
import { STOPS_ZOOM } from "@/components/map/mapLayer";
import { toMapStops } from "@/components/map/toMapStops";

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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const locale = useLocale();

  /* Erst im Browser zeichnen: ohne WebGL bleibt der Rahmen leer, statt die
     ganze Landing Page mit „WebGL2 is required" abzubrechen. */
  const [bereit, setBereit] = useState(false);
  useEffect(() => setBereit(true), []);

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

    /** Haltestellen im sichtbaren Ausschnitt holen und in die Quelle legen. */
    const nachladen = async () => {
      if (map.getZoom() < STOPS_ZOOM) return;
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
      map.fire("moveend");
    });
  }, [dunkel, locale]);

  return (
    <div
      ref={containerRef}
      className="fp-landing__map"
      role="img"
      aria-label="Kartenvorschau des Fahrplans (Bozen)"
    />
  );
}
