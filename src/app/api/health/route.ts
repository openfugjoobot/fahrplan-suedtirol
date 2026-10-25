import { NextResponse } from "next/server";
import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale } from "@/i18n/config";
import { efaGet } from "@/efa/client";

export async function GET() {
  const probe = await efaGet("XML_STOPFINDER_REQUEST", { type_sf: "any", name_sf: "Bozen" }, { timeoutMs: 4000 });
  return NextResponse.json(
    {
      status: "ok",
      efa: probe.ok ? "reachable" : "degraded",
      cache: "ok",
      time: new Date().toISOString(),
    },
    { status: probe.ok ? 200 : 200 },
  );
}
