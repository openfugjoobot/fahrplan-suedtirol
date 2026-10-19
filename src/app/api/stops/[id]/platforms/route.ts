import { NextResponse } from "next/server";
import { getPlatforms } from "@/server/usecases/mapPins";
import { upstreamError } from "@/lib/http";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    return NextResponse.json({ platforms: await getPlatforms(id) });
  } catch (error) {
    return upstreamError(error);
  }
}
