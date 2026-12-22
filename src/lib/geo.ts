export const EARTH_RADIUS_M = 6_371_000;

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

/**
 * Anfangspeilung von `from` nach `to` in Grad: 0 = Norden, im Uhrzeigersinn.
 * Großkreisformel (Orthodrome) — für die kurzen Wege im Fahrtbegleiter reicht
 * die ebene Raketenpeilung nicht, weil Bozen auf 46° Nord liegt.
 */
export function bearingDegrees(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
): number {
  const phi1 = rad(from.lat);
  const phi2 = rad(to.lat);
  const dLon = rad(to.lon - from.lon);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
