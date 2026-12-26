import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { parseCoords } from "@/lib/coords";
import { focusCamera, type CameraInsets } from "../libreCamera";
import type { CameraController } from "../camera/controller";

export interface UseMapFollowOptions {
  insets: CameraInsets;
  /** Zentraler Kamera-Controller der Karte. */
  camera?: CameraController | null;
}

/**
 * Karte folgt dem eigenen Standort (Fahrtbegleiter aktiv, Sheet offen und
 * Standort-Schalter an).
 * Jede neue Position zentriert die Karte — ohne Zoom zu aendern. Ein Klick
 * oder Ziehen auf der Karte bricht das Mitgehen nicht ab: danach steht der
 * Standort wieder mittig. Dasselbe gilt fuer die Zwei-Finger-Gesten: Drehen,
 * Neigen und Zoom halten ihren Griffpunkt fest, nicht die Kartenmitte — der
 * Punkt wandert dabei aus der Mitte, und `dragend` feuert dafuer nicht
 * (gemeldet 26.12.: „je mehr ich die Karte drehe, desto unzentrierter wird der
 * Punkt").
 */
export function useMapFollow(
  map: ml.Map | null,
  point: string | null,
  options: UseMapFollowOptions,
): void {
  const lastRef = useRef<string | null>(null);
  const pointRef = useRef(point);
  pointRef.current = point;
  const insetsRef = useRef(options.insets);
  insetsRef.current = options.insets;
  const cameraRef = useRef(options.camera);
  cameraRef.current = options.camera;

  const centerOnPoint = (target: ml.Map, coords: { lon: number; lat: number }) => {
    if (cameraRef.current) {
      cameraRef.current.request({
        source: "focus",
        kind: "point",
        lon: coords.lon,
        lat: coords.lat,
        zoom: null,
      });
      return;
    }
    focusCamera(target, coords, target.getZoom(), insetsRef.current);
  };

  useEffect(() => {
    if (!map) return;
    const recenter = () => {
      const coords = parseCoords(pointRef.current);
      if (coords) centerOnPoint(map, coords);
    };
    /*
      Eine Liste statt eines Handlers: Klick, Ziehen und die Gesten, die um
      einen Griffpunkt statt um die Kartenmitte drehen/zoomen.
    */
    const gesten = ["click", "dragend", "rotateend", "pitchend", "zoomend"] as const;
    for (const geste of gesten) map.on(geste, recenter);
    return () => {
      for (const geste of gesten) map.off(geste, recenter);
    };
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const coords = parseCoords(point);
    if (!coords) {
      lastRef.current = null;
      return;
    }
    if (lastRef.current === point) return;
    lastRef.current = point;
    centerOnPoint(map, coords);
  }, [map, point]);
}
