import { fetchMapPins } from "@/efa/endpoints/coordRequest";
import { efaLanguage, type Locale } from "@/i18n/config";
import { fetchPlatforms } from "@/efa/endpoints/stopStructure";
import type { MapPin } from "@/domain/mapPin";
import type { Platform } from "@/domain/stop";
import { cache, TTL } from "../cache";

export async function getMapPins(lat: number, lon: number, radius = 2000): Promise<MapPin[]> {
  // v3: Ortsnamen deutsch normalisiert (vorher teils italienisch bei v2).
  const key = `pins:v3:${lat.toFixed(5)}:${lon.toFixed(5)}:${radius}`;
  return cache.wrap(key, TTL.pins, () => fetchMapPins(lat, lon, radius));
}

export async function getPlatforms(stopId: string, locale: Locale = "en"): Promise<Platform[]> {
  return cache.wrap(`platforms:${locale}:${stopId}`, TTL.platforms, () =>
    fetchPlatforms(stopId, efaLanguage(locale)),
  );
}
