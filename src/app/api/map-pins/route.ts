import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getMapPins } from "@/server/usecases/mapPins";
import { upstreamError, validationError } from "@/lib/http";

const Query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().int().min(100).max(10000).default(2000),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error);

  try {
    return NextResponse.json({ pins: await getMapPins(parsed.data.lat, parsed.data.lon, parsed.data.radius) });
  } catch (error) {
    return upstreamError(error);
  }
}
