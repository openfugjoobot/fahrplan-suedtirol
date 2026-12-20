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
 *
 * Jede neue Position zentriert die Karte — ohne Zoom zu aendern. Ein Klick
 * oder Ziehen auf der Karte bricht das Mitgehen nicht ab: danach steht der
 * Standort wieder mittig (gemeldet 19.12.).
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
    focusCamera(target, coords, target.getZoom(), insetsRef.current, 350);
  };

  useEffect(() => {
    if (!map) return;
    const recenter = () => {
      const coords = parseCoords(pointRef.current);
      if (coords) centerOnPoint(map, coords);
    };
    map.on("click", recenter);
    map.on("dragend", recenter);
    return () => {
      map.off("click", recenter);
      map.off("dragend", recenter);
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
