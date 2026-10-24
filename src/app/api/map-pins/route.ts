import { NextRequest } from "next/server";
import { z } from "zod";
import { getMapPins } from "@/server/usecases/mapPins";
import { cachedJson, upstreamError, validationError } from "@/lib/http";
import { TTL } from "@/server/cache";

const Query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().int().min(100).max(25000).default(2000),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error);

  try {
    return cachedJson({ pins: await getMapPins(parsed.data.lat, parsed.data.lon, parsed.data.radius) }, TTL.pins);
  } catch (error) {
    return upstreamError(error);
  }
}
