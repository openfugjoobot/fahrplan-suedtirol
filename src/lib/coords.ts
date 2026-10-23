/**
 * EFA liefert Koordinaten als "lon,lat". Eine Stelle für alle, die daraus
 * Zahlen brauchen: Karte, Deep-Links und die API-Routen. Vorher stand überall
 * ein eigenes `split(",")`.
 */
export function parseCoords(coords?: string | null): { lat: number; lon: number } | null {
  if (!coords) return null;
  const [lon, lat] = coords.split(",").map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

/**
 * Luftlinie zwischen zwei "lon,lat"-Punkten in Metern (Näherung für kurze
 * Strecken). Dient dazu, GPS-Zittern von echten Bewegungen zu trennen.
 */
export function distanceMeters(a: string, b: string): number {
  const first = parseCoords(a);
  const second = parseCoords(b);
  if (!first || !second) return Number.POSITIVE_INFINITY;
  const mittelLat = ((first.lat + second.lat) / 2) * (Math.PI / 180);
  const dLat = (second.lat - first.lat) * 111_320;
  const dLon = (second.lon - first.lon) * 111_320 * Math.cos(mittelLat);
  return Math.hypot(dLat, dLon);
}
