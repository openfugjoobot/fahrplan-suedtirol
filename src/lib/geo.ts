const EARTH_RADIUS_M = 6_371_000;

/** Bogenmaß aus Grad. */
const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Luftlinie zwischen zwei Punkten in Metern (Haversine).
 *
 * Nur der Rückfall für die Umkreissuche: EFA liefert die Entfernung je
 * Haltestelle mit (`dm.itdOdvAssignedStops[].distance`), aber nur für die
 * nächsten zehn. Haltestellen, die in der Abfahrtsliste weiter auftauchen,
 * bekommen ihre Entfernung so aus den mitgelieferten Koordinaten.
 */
export function distanceMeters(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
): number {
  const dLat = rad(to.lat - from.lat);
  const dLon = rad(to.lon - from.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a))));
}
