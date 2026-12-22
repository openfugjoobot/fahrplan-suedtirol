import type { CompanionGeofence } from "@/domain/companion";
import { EARTH_RADIUS_M } from "@/lib/geo";
/** Genug Stuetzpunkte, damit der Kreis auch stark gezoomt rund wirkt. */
const CIRCLE_STEPS = 72;

type GeofenceCircle = Pick<CompanionGeofence, "lat" | "lon" | "radiusM" | "inside">;

function circleFeature(
  geofence: GeofenceCircle,
): GeoJSON.Feature | null {
  if (
    !Number.isFinite(geofence.lat) ||
    !Number.isFinite(geofence.lon) ||
    !Number.isFinite(geofence.radiusM) ||
    geofence.radiusM <= 0
  ) {
    return null;
  }

  const toRad = Math.PI / 180;
  const latRad = geofence.lat * toRad;
  const lonRad = geofence.lon * toRad;
  const ang = geofence.radiusM / EARTH_RADIUS_M;

  const ring: Array<[number, number]> = [];
  for (let step = 0; step < CIRCLE_STEPS; step += 1) {
    const bearing = (2 * Math.PI * step) / CIRCLE_STEPS;
    const lat2 = Math.asin(
      Math.sin(latRad) * Math.cos(ang) +
        Math.cos(latRad) * Math.sin(ang) * Math.cos(bearing),
    );
    const lon2 =
      lonRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(ang) * Math.cos(latRad),
        Math.cos(ang) - Math.sin(latRad) * Math.sin(lat2),
      );
    ring.push([lon2 / toRad, lat2 / toRad]);
  }
  // Polygon-Ring schliessen (erster Punkt = letzter Punkt).
  const startpunkt = ring[0];
  if (startpunkt) ring.push([startpunkt[0], startpunkt[1]]);

  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [ring] },
    properties: {
      active: geofence.inside,
      radiusM: geofence.radiusM,
    },
  };
}

/**
 * Fangbereiche als GeoJSON-Polygone. MapLibre kann Kreise nur in Pixeln
 * (`circle-radius`), nicht in Metern — ein Kreis in Metern muss deshalb ein
 * Polygon in WGS84 sein, damit er mit der Karte mitzoomt.
 */
export function geofenceFeatureCollection(
  geofence: GeofenceCircle | GeofenceCircle[] | null,
): GeoJSON.FeatureCollection {
  const items = geofence == null ? [] : Array.isArray(geofence) ? geofence : [geofence];
  return {
    type: "FeatureCollection",
    features: items
      .map(circleFeature)
      .filter((feature): feature is GeoJSON.Feature => feature != null),
  };
}
