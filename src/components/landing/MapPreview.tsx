"use client";

import { useEffect, useRef, useState } from "react";
import * as ml from "maplibre-gl";

import { styleFor } from "@/components/map/styles";
import { LIGHT } from "@/components/map/styles/palette.generated";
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
export function MapPreview() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const locale = useLocale();
  /*
    Erst im Browser zeichnen. Die Vorschau ist eine Zugabe auf der Landing Page
    — ohne WebGL (Tests, alte Geraete) bleibt schlicht der leere Rahmen, statt
    dass die ganze Seite mit „WebGL2 is required" abbricht (gemessen 31.10.).
  */
  const [bereit, setBereit] = useState(false);
  useEffect(() => setBereit(true), []);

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
        style: styleFor("standard", locale as MapLang),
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
        if (!map.getSource("preview-stops")) {
          map.addSource("preview-stops", { type: "geojson", data: daten });
          map.addLayer({
            id: "preview-stops",
            type: "circle",
            source: "preview-stops",
            paint: {
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3.5, 16, 6],
              /*
                Farben aus der Kartenpalette, nicht als Literal: der Waechter
                `no-raw-colors` verbietet Roh-Hex in Komponenten, und die Palette
                ist die maschinell erzeugte Bruecke von `tokens.css` zu WebGL.
              */
              "circle-color": [
                "match",
                ["get", "kind"],
                "train", legColors(false).train,
                "bus", legColors(false).bus,
                "cableway", legColors(false).cableway,
                "replacement", legColors(false).replacement,
                legColors(false).bus,
              ],
              "circle-stroke-color": LIGHT.pinStroke,
              "circle-stroke-width": 1.5,
            },
          });
        } else {
          (map.getSource("preview-stops") as { setData?: (d: unknown) => void }).setData?.(daten);
        }
      } catch {
        /* Ohne Haltestellen bleibt die Karte ein sauberer Stadtplan — kein
           Grund, die Seite mit einer Fehlermeldung zu belasten. */
      }
    })();

    return () => {
      map.remove();
    };
  }, [bereit, locale]);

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
