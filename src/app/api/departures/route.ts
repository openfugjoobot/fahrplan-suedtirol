import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDepartures } from "@/server/usecases/departures";
import { upstreamError, validationError } from "@/lib/http";

const Query = z.object({
  stop: z.string().min(1),
  limit: z.coerce.number().int().min(1).max(80).default(25),
  /** "lon,lat" — dann Abfahrten aller Haltestellen im Umkreis. */
  coord: z.string().regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/).optional(),
  radius: z.coerce.number().int().min(100).max(2000).optional(),
  /** Ankünfte statt Abfahrten. */
  arrivals: z.enum(["1", "0"]).optional(),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error);

  try {
    return NextResponse.json(
      await getDepartures(parsed.data.stop, parsed.data.limit, {
        coord: parsed.data.coord,
        radius: parsed.data.radius,
        arrivals: parsed.data.arrivals === "1",
      }),
    );
  } catch (error) {
    return upstreamError(error);
  }
}
