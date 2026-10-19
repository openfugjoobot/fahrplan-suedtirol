import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { findStops } from "@/server/usecases/stops";
import { upstreamError, validationError } from "@/lib/http";

const Query = z.object({ q: z.string().trim().min(3, "mindestens 3 Zeichen") });

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse({ q: request.nextUrl.searchParams.get("q") ?? "" });
  if (!parsed.success) return validationError(parsed.error);

  try {
    return NextResponse.json({ stops: await findStops(parsed.data.q) });
  } catch (error) {
    return upstreamError(error);
  }
}
