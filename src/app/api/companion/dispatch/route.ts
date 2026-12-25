import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { noStoreJson } from "@/lib/http";
import { runCompanionDispatch } from "@/server/companion/dispatchUseCase";
import { withStats } from "@/server/stats/withStats";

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
 * Ein eigener Endpunkt neben `/api/push/dispatch`, damit ein haengender
 * Begleiter-Lauf den Meldungsversand nicht blockiert — und umgekehrt.
 */
async function handlePost(request: NextRequest) {
  /*
    Zwei Schluessel sind erlaubt: der gemeinsame `CRON_SECRET` (GitHub-Workflow)
    und ein eigener `COMPANION_CRON_SECRET` nur fuer den Host-Waechter. So kann
    der Minutentakt eingerichtet werden, ohne den bestehenden Schluessel zu
    rotieren oder ihn auf dem Host zu speichern.
  */
  const secrets = [process.env.CRON_SECRET, process.env.COMPANION_CRON_SECRET]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));
  if (secrets.length === 0) {
    return NextResponse.json(
      { code: "not_configured", message: "CRON_SECRET ist nicht gesetzt" },
      { status: 503 },
    );
  }
  const authorization = request.headers.get("authorization");
  if (!secrets.some((secret) => matchesSecret(authorization, secret))) {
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

export const POST = withStats("companion/dispatch", handlePost);
