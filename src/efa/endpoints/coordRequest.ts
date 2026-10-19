import { efaGet } from "../client";
import { mapPins } from "../mappers/coord";
import type { MapPin } from "@/domain/mapPin";

export async function fetchMapPins(lat: number, lon: number, radius = 2000): Promise<MapPin[]> {
  const result = await efaGet<unknown>("XML_COORD_REQUEST", {
    inclFilter: 1,
    coordListFormat: "JSON",
    coordListOutputFormat: "JSON",
    scale: 14,
    type_1: "stop",
    coord: `${lon}:${lat}:WGS84[DD.ddddd]`,
    radius_1: radius,
  });
  if (!result.ok) throw result.error;
  return mapPins(result.data);
}
