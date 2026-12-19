import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import type { CompanionGeofence } from "@/domain/companion";
import { geofenceFeatureCollection } from "../geofence";
import { SOURCE_GEOFENCE } from "./sources";

/**
 * Fangbereich des Fahrtbegleiters in die eigene Quelle schreiben. Die Layer
 * lesen `active` aus den Eigenschaften und faerben den Kreis dann gruen.
 */
export function useMapGeofence(
  map: ml.Map | null,
  geofence: CompanionGeofence[] | null,
): { apply: () => void } {
  const geofenceRef = useRef(geofence);
  geofenceRef.current = geofence;

  const apply = () => {
    if (!map) return;
    const source = map.getSource(SOURCE_GEOFENCE) as ml.GeoJSONSource | undefined;
    source?.setData?.(geofenceFeatureCollection(geofenceRef.current));
  };

  useEffect(() => {
    apply();
    // Die Kreise werden nur neu geschrieben, wenn sich Stand oder Ortung
    // aendern — nicht bei jedem Render der App.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, geofence]);

  return { apply };
}
