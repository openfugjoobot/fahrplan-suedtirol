import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { noStoreJson } from "@/lib/http";
import { runPushDispatch, runPushTest } from "@/server/push/dispatchUseCase";

export const dynamic = "force-dynamic";

function matchesSecret(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Wird vom geplanten Lauf (GitHub Actions, alle 10 Minuten) mit dem
 * CRON_SECRET aufgerufen: prueft EFA-Meldungen und verschickt neue wichtige.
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
    const isTest = request.nextUrl.searchParams.get("test") === "1";
    return noStoreJson(isTest ? await runPushTest() : await runPushDispatch());
  } catch (error) {
    console.error("push dispatch failed", error);
    return NextResponse.json(
      { code: "internal", message: "push dispatch failed" },
      { status: 500 },
    );
  }
}
