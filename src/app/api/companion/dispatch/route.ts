import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { noStoreJson } from "@/lib/http";
import { runCompanionDispatch } from "@/server/companion/dispatchUseCase";

export const dynamic = "force-dynamic";

function matchesSecret(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Wird vom Minutentakt (Host-Cron) und vom 10-Minuten-Workflow aufgerufen:
 * prueft alle aktiven Fahrtbegleiter und verschickt neue Ereignisse.
 *
 * Ein eigener Endpunkt neben `/api/push/dispatch`, damit ein haengender
 * Begleiter-Lauf den Meldungsversand nicht blockiert — und umgekehrt.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { code: "not_configured", message: "CRON_SECRET ist nicht gesetzt" },
      { status: 503 },
    );
  }
  if (!matchesSecret(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ code: "unauthorized", message: "unauthorized" }, { status: 401 });
  }
  try {
    return noStoreJson(await runCompanionDispatch());
  } catch (error) {
    console.error("companion dispatch failed", error);
    return NextResponse.json(
      { code: "internal", message: "companion dispatch failed" },
      { status: 500 },
    );
  }
}
