import * as ml from "maplibre-gl";

import {
  legsToFeatures,
  stopFeaturesOf,
  endpointsOf,
} from "../styles/preview/route";
import { motKind } from "@/components/ui/mot";
import type { Connection } from "@/domain/connection";
import type { platformsToGeoJson } from "../librePlatforms";
import type { MapStop } from "../toMapStops";

/*
  Quell- und Layer-IDs der Karte. Sie stehen an EINER Stelle, weil mehrere
  Hooks dieselben Quellen schreiben — wer die ID doppelt tippt, schreibt
  stillschweigend ins Leere.
*/

export const SOURCE_STOPS = "stops";

/*
  Aktive Punkte (Start, Ziel, Zwischenziel, getippter Kartenpunkt) in einer
  EIGENEN Quelle. In Leaflet lag das im `activePane`, getrennt von den
  geladenen Haltestellen; hier lagen beide in `SOURCE_STOPS`, und jeder
  `moveend`-Refresh (`applyStops(map, next, …)`) ueberschrieb die Quelle
  komplett — der getippte Kartenpunkt verschwand also, sobald die
  Umgebungs-Haltestellen geladen waren.
*/
export const SOURCE_ACTIVE = "active-points";
export const SOURCE_ROUTE = "route";
export const SOURCE_ENDPOINTS = "route-endpoints";
export const SOURCE_TRIP_STOPS = "route-stops";
export const SOURCE_PLATFORMS = "platforms";
export const SOURCE_TRIP_RUN = "trip-run";
export const SOURCE_GEOFENCE = "companion-geofence";

export function applyStops(
  map: ml.Map,
  stops: MapStop[],
  activeIds: Array<string | null | undefined>,
) {
  const src = map.getSource(SOURCE_STOPS) as ml.GeoJSONSource | undefined;
  const active = new Set(
    activeIds.filter((id): id is string => typeof id === "string" && id !== ""),
  );
  src?.setData?.({
    type: "FeatureCollection",
    features: stops.map((s) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] },
      properties: {
        id: s.id,
        name: s.name,
        kind: motKind(s.mot),
        // lat/lon gehoeren mit: stopAtPoint() verwirft Features ohne
        // Koordinaten, und das Popup braucht sie fuer den Haltestellen-Link.
        lat: s.lat,
        lon: s.lon,
        active: active.size === 0 || active.has(s.id),
      },
    })),
  });
}

/**
 * Aktive Punkte (Start, Ziel, Zwischenziel, getippter Kartenpunkt) in ihre
 * EIGENE Quelle schreiben.
 *
 * Getrennt von `applyStops`, weil jeder `moveend`-Refresh die Haltestellen-
 * Quelle komplett neu beschreibt — in derselben Quelle verschwand der
 * getippte Kartenpunkt, sobald die Umgebungs-Haltestellen geladen waren
 * (gemeldet 29.10.). In Leaflet lag er im `activePane` und war davon
 * unberuehrt.
 */
export function applyActivePoints(map: ml.Map, stops: MapStop[]) {
  const src = map.getSource(SOURCE_ACTIVE) as ml.GeoJSONSource | undefined;
  src?.setData?.({
    type: "FeatureCollection",
    features: stops.map((s) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] },
      properties: { name: s.name },
    })),
  });
}

export function applyConnection(map: ml.Map, connection: Connection | null) {
  const lineSrc = map.getSource(SOURCE_ROUTE) as ml.GeoJSONSource | undefined;
  const endSrc = map.getSource(SOURCE_ENDPOINTS) as ml.GeoJSONSource | undefined;
  const stopsSrc = map.getSource(SOURCE_TRIP_STOPS) as ml.GeoJSONSource | undefined;

  if (!connection) {
    lineSrc?.setData?.({ type: "FeatureCollection", features: [] });
    endSrc?.setData?.({ type: "FeatureCollection", features: [] });
    /*
      Die Halte-Ebene wird mit geleert — aber nur hier, wo die Verbindung
      verschwindet. `route-stops` ist auch die Ebene der laufenden Fahrt
      (`route-run-stops`, `route-ours`); hat die Vorrang, schreibt
      `writeRunStops` sie im selben Durchlauf neu (der Effekt haengt an
      `connection`). Ohne das Leeren blieben die Halte des Fahrtbegleiters
      nach dem Schliessen auf der Karte stehen (gemeldet 18.12.).
    */
    stopsSrc?.setData?.({ type: "FeatureCollection", features: [] });
    return;
  }

  const features = legsToFeatures(connection);
  lineSrc?.setData?.({ type: "FeatureCollection", features });
  endSrc?.setData?.({ type: "FeatureCollection", features: endpointsOf(features) });
  if (features.length > 0) {
    stopsSrc?.setData?.({ type: "FeatureCollection", features: stopFeaturesOf(connection) });
  }
}

/**
 * Steige einer Haltestelle als GeoJSON: duenne Linie vom Halt zum Steig, die
 * Kugel als Punkt (siehe `librePlatforms`).
 */
export function writePlatforms(
  map: ml.Map,
  data: ReturnType<typeof platformsToGeoJson>,
): void {
  (map.getSource(SOURCE_PLATFORMS) as ml.GeoJSONSource | undefined)?.setData?.(data);
}
