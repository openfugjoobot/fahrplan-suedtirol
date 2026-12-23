"use client";

import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

/**
 * Die Kartenbedienung ist MapLibres eigene: Zoom + Kompass
 * (`NavigationControl`) und Standort (`GeolocateControl`). Frueher stand hier
 * eine eigene Knopfreihe in `AppShell` (Wunsch 19.12.), die dieselben Dinge
 * nachbaute — inklusive Nord-/Kurs-Knopf und Aufklappen. Seit 23.12. ist sie
 * weg (Wunsch: „native MapLibre/Protomaps-Kartenbedienung, nicht die
 * nachgebaute").
 *
 * Was dabei bei uns bleibt und deshalb hier durchgereicht wird:
 *
 * - **Der eigene Punkt.** `showUserLocation` ist aus: der Standort-Marker
 *   kommt aus `useMapUserLocation` (ein Puls-Punkt, an dem auch der
 *   Fahrtbegleiter und die Geofence haengen). Zwei Punkte uebereinander waeren
 *   genau die Art Doppelung, die die eigene Reihe hatte.
 * - **Die Ortung selbst** bleibt bei `useGeolocation` — der Fix geht als
 *   `onLocateFix` zurueck (Punkt + Frische), Fehler als `onLocateError`.
 * - **Die Kamera faehrt das Control.** `trackUserLocation: false`, kein
 *   `fitBoundsOptions`-Eingriff: der Knopf zentriert auf die Position, Zoom
 *   bleibt wie er ist — bewusst nativ (Entscheidung 23.12.).
 *
 * Die Beschriftung der Knoepfe kommt nicht von hier, sondern aus
 * `MapOptions.locale` (`mapLocale.ts`): MapLibre liest sie beim Bau der Karte
 * und beschriftet den Standort-Knopf erst asynchron nach.
 */

export interface MapControlsOptions {
  /** Standort ermittelt: Punkt merken (die Kamera hat das Control gefahren). */
  onLocateFix?: (fix: { lat: number; lon: number }) => void;
  /** Ortung gescheitert (Zeitlimit, Berechtigung entzogen). */
  onLocateError?: () => void;
}

export function useMapControls(map: ml.Map | null, options: MapControlsOptions): void {
  /*
    Rueckrufe in Refs: die Controls werden einmal gebaut, der Aufrufer darf
    seine Handler trotzdem mit jedem Render neu erzeugen.
  */
  const fixRef = useRef(options.onLocateFix);
  fixRef.current = options.onLocateFix;
  const fehlerRef = useRef(options.onLocateError);
  fehlerRef.current = options.onLocateError;

  useEffect(() => {
    if (!map) return;

    const navigation = new ml.NavigationControl({
      // Kursanzeige am Kompass; es gibt keinen eigenen Neigungs-Knopf.
      visualizePitch: true,
    });
    const geolocate = new ml.GeolocateControl({
      /*
        Dieselben Vorgaben wie `useGeolocation`: kein Standort vom Seitenaufruf
        (`maximumAge: 0`), hohe Genauigkeit, 10 s Zeitlimit. Ohne
        `trackUserLocation` gibt es kein Dauerfolgen und keinen eigenen Punkt.
      */
      positionOptions: { enableHighAccuracy: true, maximumAge: 0, timeout: 10_000 },
      trackUserLocation: false,
      showUserLocation: false,
      showAccuracyCircle: false,
    });

    /*
      Beide in die Ecke unten rechts: MapLibre haengt bei `bottom`-Positionen
      jeden neuen Control VOR den vorhandenen ein, der Standort-Knopf steht
      damit ueber dem Zoom und beide ueber der Attribution.
    */
    map.addControl(navigation, "bottom-right");
    map.addControl(geolocate, "bottom-right");

    const onGeolocate = (event: ml.GeolocatePositionEvent) => {
      fixRef.current?.({
        lat: event.coords.latitude,
        lon: event.coords.longitude,
      });
    };
    const onFehler = () => {
      fehlerRef.current?.();
    };

    geolocate.on("geolocate", onGeolocate);
    geolocate.on("error", onFehler);

    return () => {
      geolocate.off("geolocate", onGeolocate);
      geolocate.off("error", onFehler);
      /*
        Beim Abbau der Komponente ist die Karte ueber `useMapInstance` schon
        entfernt — `removeControl` liefe dann ins Leere.
      */
      try {
        map.removeControl(geolocate);
        map.removeControl(navigation);
      } catch {
        // Karte ist bereits weg; ihre Controls sind es dann auch.
      }
    };
  }, [map]);
}
