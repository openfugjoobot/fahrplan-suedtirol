import { NextRequest, NextResponse } from "next/server";
import { readUsageReport } from "@/server/stats/dashboard";
import { dayInRome, lastDays } from "@/server/stats/time";
import { parseRange } from "../range";

/*
  `GET /analytics/report?range=7` — dieselben Zahlen als JSON, für ein Skript
  oder einen Blick von der Kommandozeile. Kein `withStats`: das Dashboard ist
  nicht Teil der Nutzungsmessung.
*/

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const range = parseRange(request.nextUrl.searchParams.get("range") ?? undefined);
  try {
    const report = await readUsageReport(lastDays(range, dayInRome()));
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("analytics: report failed", error);
    return NextResponse.json(
      { error: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
