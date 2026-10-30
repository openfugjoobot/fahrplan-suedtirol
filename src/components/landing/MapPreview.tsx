"use client";

import { useEffect, useRef, useState } from "react";
import * as ml from "maplibre-gl";

import { styleFor } from "@/components/map/styles";
import { DARK, LIGHT } from "@/components/map/styles/palette.generated";
import { legColors } from "@/components/map/styles/preview/route";
import { motKind } from "@/components/ui/mot";
import { useLocale } from "@/i18n/provider";
import type { MapLang } from "@/components/map/styles";

/**
 * Kartenvorschau auf der Landing Page: Bozen, echte Haltestellen aus EFA.
 *
 * Absichtlich NUR ansehen und schieben: Ziehen und Zoomen sind erlaubt —
 * das ist das Gefühl der Karte, das man zeigen will. Klicks, Doppelklicks,
 * Rollen und Drehen sind aus, damit niemand versehentlich einen Kartenpunkt
 * setzt oder in den Anwendungszustand greift (Wunsch 31.10.).
 *
 * Die Haltestellen kommen ueber dieselbe Route wie in der App
 * (`/api/map-pins`), nur gelesen: keine Suche, kein Popup, keine Steige.
 */
/**
 * Der Layer der Vorschau-Haltestellen — an einer Stelle, weil ihn sowohl der
 * Erstaufbau als auch der Theme-Wechsel braucht. Zwei Kopien waeren die Art
 * Fehler, die wir heute schon einmal hatten (Karte leer nach Stilwechsel).
 */
function haltestellenLayer(): ml.LayerSpecification {
  const farben = legColors(false);
  return {
    id: "preview-stops",
    type: "circle",
    source: "preview-stops",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3.5, 16, 6],
      /* Farben aus der Kartenpalette, nicht als Literal: `no-raw-colors`
         verbietet Roh-Hex in Komponenten. */
      "circle-color": [
        "match",
        ["get", "kind"],
        "train", farben.train,
        "bus", farben.bus,
        "cableway", farben.cableway,
        "replacement", farben.replacement,
        farben.bus,
      ],
      "circle-stroke-color": LIGHT.pinStroke,
      "circle-stroke-width": 1.5,
    },
  } as ml.LayerSpecification;
}

/**
 * Beschriftung der Haltestellen — wie in der App: Name unter dem Punkt, Halo
 * gegen den Untergrund, Kollisionen laesst MapLibre selbst aus.
 *
 * Ohne sie war die Vorschau eine Ansammlung blauer Punkte, in der niemand etwas
 * erkennt (gemeldet 31.10.). Eigener Layer nach dem Kreis, damit der Text
 * ueber den Punkten liegt.
 */
function haltestellenLabels(dunkel: boolean): ml.LayerSpecification {
  const palette = dunkel ? DARK : LIGHT;
  return {
    id: "preview-stops-label",
    type: "symbol",
    source: "preview-stops",
    minzoom: 12,
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      /* Etwas groesser als in der App (10-11 px): die Vorschau steht auf einer
         grossen Flaeche und wird aus einigem Abstand gelesen. */
      "text-size": ["interpolate", ["linear"], ["zoom"], 12, 11, 15, 12.5, 17, 14],
      "text-offset": [0, 1.1],
      "text-anchor": "top",
      /*
        Beschriftung nur fuer die groessten Halte. Im Stadtgebiet von Bozen
        stehen die Halte so dicht, dass ALLE Namen die Vorschau in ein
        Textfeld verwandeln (gemessen 31.10.) — auf der Landing Page soll man
        die Karte erkennen, nicht jede Haltestelle lesen.
      */
      "text-optional": true,
      "text-max-width": 9,
    },
    paint: {
      "text-color": palette.label,
      "text-halo-color": palette.labelHalo,
      "text-halo-width": 1.4,
    },
  } as ml.LayerSpecification;
}

export function MapPreview() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  /** Karte und geladene Haltestellen — fuer den Stilwechsel ohne Neubau. */
  const mapRef = useRef<ml.Map | null>(null);
  const datenRef = useRef<GeoJSON.FeatureCollection | null>(null);
  const locale = useLocale();
  /*
    Erst im Browser zeichnen. Die Vorschau ist eine Zugabe auf der Landing Page
    — ohne WebGL (Tests, alte Geraete) bleibt schlicht der leere Rahmen, statt
    dass die ganze Seite mit „WebGL2 is required" abbricht (gemessen 31.10.).
  */
  const [bereit, setBereit] = useState(false);
  useEffect(() => setBereit(true), []);

  /*
    Dunkelzustand vom `<html>` lesen — dieselbe Quelle wie `BrandLink` und der
    App-Theme-Schalter (`data-theme`). So folgt die Vorschau dem Wechsel sofort,
    ohne dass die Landing Page einen eigenen Theme-Zustand braucht.
  */
  const [dunkel, setDunkel] = useState(false);
  useEffect(() => {
    const lesen = () => setDunkel(document.documentElement.dataset.theme === "dark");
    lesen();
    const beobachter = new MutationObserver(lesen);
    beobachter.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => beobachter.disconnect();
  }, []);

  useEffect(() => {
    if (!bereit || !containerRef.current) return;

    /* Derselbe Worker wie in `MapView`: der Next-Build kopiert ihn nicht ins
       Bundle, deshalb liegt er als statische Datei unter `public/`. */
    if (typeof ml.setWorkerUrl === "function") {
      ml.setWorkerUrl("/maplibre-gl-worker.mjs");
    }

    const MapCtor = (ml as unknown as { Map: typeof ml.Map }).Map;
    let map: ml.Map;
    try {
      map = new MapCtor({
        container: containerRef.current,
        style: styleFor(dunkel ? "contrast" : "standard", locale as MapLang),
        center: [11.3548, 46.4983],
        zoom: 13,
        /* Nur schieben und zoomen — kein Drehen, keine Steuerung:
           `dragPan` an, `scrollZoom` an, alles andere aus. */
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

    /* Zoom-Knopf bleibt: er ist die einzige Bedienung neben der Geste und
       steht in der Ecke, wo niemand beim Wischen hinlangt. */
    map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");

    (async () => {
      try {
        const antwort = await fetch(`/api/map-pins?lat=46.49830&lon=11.35480&radius=4000&locale=${locale}`);
        if (!antwort.ok) return;
        const body = (await antwort.json()) as {
          pins?: Array<{ id: string; name: string; coords: string; mot?: string }>;
        };
        const features = (body.pins ?? []).flatMap((pin) => {
          const [lon, lat] = pin.coords.split(",").map(Number);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
          return [
            {
              type: "Feature" as const,
              geometry: { type: "Point" as const, coordinates: [lon, lat] },
              properties: { name: pin.name, kind: motKind(pin.mot) },
            },
          ];
        });
        /*
          Quelle und Layer bei Bedarf anlegen: die Karte hat sie nicht von
          selbst, und `getSource` auf einer fehlenden Quelle liefert undefined
          (dann waere die Vorschau stiller Stadtplan ohne Punkte).
        */
        const daten = { type: "FeatureCollection" as const, features };
        datenRef.current = daten as unknown as GeoJSON.FeatureCollection;
        if (!map.getSource("preview-stops")) {
          map.addSource("preview-stops", { type: "geojson", data: daten });
          map.addLayer(haltestellenLayer());
          map.addLayer(haltestellenLabels(dunkel));
        } else {
          (map.getSource("preview-stops") as { setData?: (d: unknown) => void }).setData?.(daten);
        }
      } catch {
        /* Ohne Haltestellen bleibt die Karte ein sauberer Stadtplan — kein
           Grund, die Seite mit einer Fehlermeldung zu belasten. */
      }
    })();

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [bereit, locale]);

  /*
    Theme-Wechsel: nur den Stil umschalten, nicht die Karte neu bauen — sonst
    spraenge die Vorschau bei jedem Dark/Light-Wechsel zurueck auf Bozen.
    `setStyle` raeumt Quellen und Layer weg, deshalb danach die Haltestellen
    erneut setzen (derselbe Weg wie in `MapView`, gemeldet 31.10.).
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const ziel = dunkel ? "contrast" : "standard";
    if (map.getStyle()?.name === ziel) return;
    map.setStyle(styleFor(ziel, locale as MapLang));
    map.once("styledata", () => {
      const daten = datenRef.current;
      if (!daten || map.getSource("preview-stops")) return;
      map.addSource("preview-stops", { type: "geojson", data: daten });
      map.addLayer(haltestellenLayer());
      map.addLayer(haltestellenLabels(dunkel));
    });
  }, [dunkel, locale]);

  return (
    <div
      ref={containerRef}
      className="fp-landing__map"
      /* Der Rahmen ist rein optisch; die Karte selbst fuellt ihn. */
      aria-hidden="false"
      role="img"
      aria-label="Kartenvorschau des Fahrplans (Bozen)"
    />
  );
}
