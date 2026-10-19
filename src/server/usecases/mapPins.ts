import { fetchMapPins } from "@/efa/endpoints/coordRequest";
import { fetchPlatforms } from "@/efa/endpoints/stopStructure";
import type { MapPin } from "@/domain/mapPin";
import type { Platform } from "@/domain/stop";
import { cache, TTL } from "../cache";

export async function getMapPins(lat: number, lon: number, radius = 2000): Promise<MapPin[]> {
  const key = `pins:${lat.toFixed(3)}:${lon.toFixed(3)}:${radius}`;
  return cache.wrap(key, TTL.pins, () => fetchMapPins(lat, lon, radius));
}

export async function getPlatforms(stopId: string): Promise<Platform[]> {
  return cache.wrap(`platforms:${stopId}`, TTL.platforms, () => fetchPlatforms(stopId));
}
