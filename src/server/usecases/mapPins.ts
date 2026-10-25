import { fetchMapPins } from "@/efa/endpoints/coordRequest";
import { efaLanguage, type Locale } from "@/i18n/config";
import { fetchPlatforms } from "@/efa/endpoints/stopStructure";
import type { MapPin } from "@/domain/mapPin";
import type { Platform } from "@/domain/stop";
import { cache, TTL } from "../cache";

export async function getMapPins(
  lat: number,
  lon: number,
  radius = 2000,
  locale: Locale = "en",
): Promise<MapPin[]> {
  // v4: Sprache im Schluessel, sonst liefert der Cache die Namen der anderen Sprache.
  const key = `pins:v4:${locale}:${lat.toFixed(5)}:${lon.toFixed(5)}:${radius}`;
  return cache.wrap(key, TTL.pins, () => fetchMapPins(lat, lon, radius, efaLanguage(locale)));
}

export async function getPlatforms(stopId: string, locale: Locale = "en"): Promise<Platform[]> {
  return cache.wrap(`platforms:${locale}:${stopId}`, TTL.platforms, () =>
    fetchPlatforms(stopId, efaLanguage(locale)),
  );
}
