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
