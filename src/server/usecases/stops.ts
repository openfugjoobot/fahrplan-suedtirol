import { fetchStops } from "@/efa/endpoints/stopFinder";
import { efaLanguage, type Locale } from "@/i18n/config";
import { fetchMapPins } from "@/efa/endpoints/coordRequest";
import type { Stop } from "@/domain/stop";
import { cache, TTL } from "../cache";

export async function findStops(query: string, locale: Locale = "en"): Promise<Stop[]> {
  const normalized = query.trim();
  if (normalized.length < 3) return [];
  // Ortsnamen kommen ausschließlich aus EFA (`mainLoc`/`omc`) — alte
  // Cache-Einträge mit italienischen Orten müssen deshalb verworfen werden.
  return cache.wrap(`stops:v6:${locale}:${normalized.toLowerCase()}`, TTL.stops, () =>
    fetchStops(normalized, efaLanguage(locale)),
  );
}

/** Haltestellen im Umkreis eines GPS-Punkts (naechste zuerst). */
export async function findStopsNearby(
  lat: number,
  lon: number,
  radius = 500,
  locale: Locale = "en",
): Promise<Stop[]> {
  const key = `stops-near:v5:${locale}:${lat.toFixed(5)}:${lon.toFixed(5)}:${radius}`;
  return cache.wrap(key, TTL.stops, async () => {
    const pins = await fetchMapPins(lat, lon, radius, efaLanguage(locale));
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
