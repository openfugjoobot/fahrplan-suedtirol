import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDepartures } from "@/server/usecases/departures";
import { upstreamError, validationError } from "@/lib/http";

const Query = z.object({
  stop: z.string().min(1),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error);

  try {
    return NextResponse.json(await getDepartures(parsed.data.stop, parsed.data.limit));
  } catch (error) {
    return upstreamError(error);
  }
}
