import { NextResponse } from "next/server";
import { efaGet } from "@/efa/client";
import { cache } from "@/server/cache";

export async function GET() {
  const probe = await efaGet("XML_STOPFINDER_REQUEST", { type_sf: "any", name_sf: "Bozen" }, { timeoutMs: 4000 });
  let cacheOk = true;
  try {
    cache.ping();
  } catch {
    cacheOk = false;
  }
  const ok = probe.ok && cacheOk;
  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      efa: probe.ok ? "reachable" : "unreachable",
      cache: cacheOk ? "ok" : "error",
      time: new Date().toISOString(),
    },
    { status: ok ? 200 : 503 },
  );
}
