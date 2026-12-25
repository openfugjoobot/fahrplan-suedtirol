import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { parseCoords } from "@/lib/coords";

/**
 * Eigener Standort als HTML-Marker — wie in der frueheren Kartenfassung.
 * Warum kein Kreis-Layer: MapLibre kann `circle-radius` nicht zeitgesteuert
 * animieren. Die Spec kennt nur `transition` (Uebergang zwischen zwei Werten,
 * kein Dauerlauf) und Ausdruecke ueber Zoom und Feature-Daten — keinen
 * Zeitbezug, kein `sin`. Ein `requestAnimationFrame`-Loop waere moeglich, kostet
 * aber einen Map-Repaint pro Frame.
 * Ein `Marker` mit HTML-Element umgeht das: die Animation laeuft als CSS im
 * Compositor, `prefers-reduced-motion` greift automatisch, und es ist exakt
 * dieselbe Optik wie vorher (`.user-dot`, `@keyframes fp-user-ping`).
 * Der Marker liegt in einem eigenen DOM-Container ueber der Leinwand — beim
 * Standort ist das richtig, er soll immer obenauf sein.
 */
export function useMapUserLocation(
  map: ml.Map | null,
  userLocation: string | null,
  label: string,
): { apply: () => void } {
  /** Eigener Standort als HTML-Marker (siehe `applyMe`). */
  const meMarkerRef = useRef<ml.Marker | null>(null);
  const labelRef = useRef(label);
  labelRef.current = label;

  const coords = parseCoords(userLocation);

  /*
    Kein `getSource`-Guard: der Standort ist ein HTML-Marker, keine
    GeoJSON-Quelle. Ein fehlender Guard haette ihn beim ersten Render
    verworfen, bevor die Karte steht — der Marker prueft das selbst.
  */
  const apply = () => {
    if (!map) return;

    if (!coords) {
      meMarkerRef.current?.remove();
      meMarkerRef.current = null;
      return;
    }

    if (!meMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "user-dot";
      el.innerHTML =
        '<span class="user-dot__pulse" aria-hidden="true"></span>' +
        '<span class="user-dot__core" aria-hidden="true"></span>';
      /*
        Groesse und Anker wie in der frueheren Fassung (18x18, Mitte) — sonst sitzt der Punkt
        neben dem Ring und beide neben der echten Position.
      */
      meMarkerRef.current = new ml.Marker({ element: el, anchor: "center" })
        .setLngLat([coords.lon, coords.lat])
        .addTo(map);
    } else {
      meMarkerRef.current.setLngLat([coords.lon, coords.lat]);
    }

    const el = meMarkerRef.current.getElement();
    el.title = labelRef.current;
    /*
      Der Punkt ist Kartenzubehör wie Maßstab und Logo; Screenreader lesen
      ihn nicht vor. Der Standort steht in der Suchmaske.
    */
    el.setAttribute("aria-hidden", "true");
  };

  useEffect(() => {
    apply();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, userLocation, label]);

  // Karte weg: Marker mitnehmen (er haengt an der Karte).
  useEffect(() => {
    if (!map) return;
    return () => {
      meMarkerRef.current?.remove();
      meMarkerRef.current = null;
    };
  }, [map]);

  return { apply };
}
