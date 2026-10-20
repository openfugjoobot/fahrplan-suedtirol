import type { MapPin } from "@/domain/mapPin";

export interface MapStop {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  /** EFA MOT-Liste der Haltestelle, für das Verkehrsmittel-Icon. */
  mot?: string;
}

/**
 * EFA-Pins → Kartenhaltestellen. Pins ohne brauchbare Koordinate fallen weg,
 * doppelte IDs werden zusammengefasst (der erste Treffer gilt).
 */
export function toMapStops(pins: MapPin[]): MapStop[] {
  const seen = new Set<string>();
  const out: MapStop[] = [];

  for (const pin of pins) {
    if (seen.has(pin.id)) continue;
    const [lon, lat] = (pin.coords ?? "").split(",").map(Number);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    seen.add(pin.id);
    out.push({ id: pin.id, name: pin.name, place: pin.place, lat, lon, mot: pin.mot || undefined });
  }

  return out;
}
