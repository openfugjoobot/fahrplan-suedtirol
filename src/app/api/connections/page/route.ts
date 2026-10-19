import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pageConnections } from "@/server/usecases/connections";
import { upstreamError, validationError } from "@/lib/http";

const Query = z.object({
  session: z.string().min(1),
  request: z.string().min(1).default("1"),
  dir: z.enum(["prev", "next"]).default("next"),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error);

  try {
    const connections = await pageConnections(
      { sessionId: parsed.data.session, requestId: parsed.data.request },
      parsed.data.dir,
    );
    return NextResponse.json({ connections });
  } catch (error) {
    return upstreamError(error);
  }
}
