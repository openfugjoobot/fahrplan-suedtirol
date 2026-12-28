import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { validationError } from "@/lib/http";
import { createDeviceStore, registerDevice } from "@/server/push/devices";
import { consume } from "@/server/push/rateLimit";
import { withStats } from "@/server/stats/withStats";
import { trackDevice } from "@/server/stats/track";

/*
  `POST /api/devices` — native Push-Registrierung anlegen.

  Der Client schickt, was er weiss (Installation, Plattform, Token, Sprache),
  und bekommt `deviceId` und `credential` genau einmal zurueck. Es gibt hier
  bewusst keine Liste und kein „alle Geraete“ — der Endpunkt kennt nur das
  Anlegen; Lesen und Aendern laufen ueber die `deviceId` mit Credential.
*/

const Body = z.object({
  installationId: z.string().uuid(),
  platform: z.enum(["android", "ios"]),
  pushToken: z.string().min(1).max(4096),
  locale: z.enum(LOCALES).catch(DEFAULT_LOCALE),
  appVersion: z.string().min(1).max(64),
});

/*
  Zwei Grenzen, weil eine allein nicht reicht.

  Die Grenze je `installationId` bremst eine Schleife desselben Clients. Sie
  sieht aber kein Fluten mit immer neuen IDs: jede ID bringt ihr eigenes
  Budget mit, und jede Registrierung schreibt einen Datensatz.

  Deshalb zusaetzlich ein globaler Zaehler je Minute. Er hat keinen Bezug zu
  einer Person — kein IP, kein User-Agent, nur eine Zahl in Redis (ADR 0011).
  Die 120 sind grosszuegig fuer echte Installationswellen und deckeln ein
  Fluten bei zwei Registrierungen je Sekunde.
*/
const PER_INSTALL_LIMIT = 5;
const PER_INSTALL_WINDOW_MS = 10 * 60 * 1000;
const GLOBAL_LIMIT = 120;
const GLOBAL_WINDOW_MS = 60 * 1000;

function zuViele(): NextResponse {
  return NextResponse.json(
    { code: "rate_limited", message: "Zu viele Registrierungen. Bitte später erneut." },
    { status: 429, headers: { "Cache-Control": "no-store" } },
  );
}

async function handlePost(request: NextRequest) {
  const raw: unknown = await request.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    const guess = (raw as { locale?: string } | null)?.locale;
    const locale: Locale =
      guess === "it" || guess === "en" || guess === "de" ? guess : DEFAULT_LOCALE;
    return validationError(parsed.error, locale);
  }

  if (!(await consume("device-register", GLOBAL_LIMIT, GLOBAL_WINDOW_MS))) return zuViele();
  // Ein Aufrufer, der im Kreis registriert, ist entweder kaputt oder boshaft.
  if (
    !(await consume(
      `device-register:${parsed.data.installationId}`,
      PER_INSTALL_LIMIT,
      PER_INSTALL_WINDOW_MS,
    ))
  ) {
    return zuViele();
  }
  const { device, credential } = await registerDevice(createDeviceStore(), parsed.data);
  trackDevice("register");
  // Das Credential darf in keinem Cache landen, auch nicht kurz.
  return NextResponse.json(
    {
      deviceId: device.deviceId,
      credential,
      locale: device.locale,
      createdAt: device.createdAt,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}

export const POST = withStats("devices", handlePost);
