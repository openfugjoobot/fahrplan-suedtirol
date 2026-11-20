import { NextResponse } from "next/server";
import { efaGet } from "@/efa/client";

export async function GET() {
  const probe = await efaGet("XML_STOPFINDER_REQUEST", { type_sf: "any", name_sf: "Bozen" }, { timeoutMs: 4000 });
  return NextResponse.json(
    {
      status: probe.ok ? "ok" : "degraded",
      efa: probe.ok ? "reachable" : "unreachable",
      cache: "ok",
      time: new Date().toISOString(),
    },
    { status: probe.ok ? 200 : 503 },
  );
}
