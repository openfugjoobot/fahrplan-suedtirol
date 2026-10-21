import { fetchStops } from "@/efa/endpoints/stopFinder";
import { fetchMapPins } from "@/efa/endpoints/coordRequest";
import type { Stop } from "@/domain/stop";
import { cache, TTL } from "../cache";

export async function findStops(query: string): Promise<Stop[]> {
  const normalized = query.trim();
  if (normalized.length < 3) return [];
  // v2: odvSugMacro liefert mehr und anders sortierte Treffer — alter Cache passt nicht.
  return cache.wrap(`stops:v2:${normalized.toLowerCase()}`, TTL.stops, () => fetchStops(normalized));
}

/** Haltestellen im Umkreis eines GPS-Punkts (naechste zuerst). */
export async function findStopsNearby(lat: number, lon: number, radius = 500): Promise<Stop[]> {
  const key = `stops-near:${lat.toFixed(5)}:${lon.toFixed(5)}:${radius}`;
  return cache.wrap(key, TTL.stops, async () => {
    const pins = await fetchMapPins(lat, lon, radius);
    return pins
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map((pin) => ({
        id: pin.id,
        name: pin.name,
        place: pin.place,
        coords: pin.coords,
        modes: pin.mot,
        kind: "stop" as const,
      }));
  });
}
