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

async function handlePost(request: NextRequest) {
  const raw: unknown = await request.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    const guess = (raw as { locale?: string } | null)?.locale;
    const locale: Locale =
      guess === "it" || guess === "en" || guess === "de" ? guess : DEFAULT_LOCALE;
    return validationError(parsed.error, locale);
  }

  // Ein Aufrufer, der im Kreis registriert, ist entweder kaputt oder boshaft.
  const allowed = await consume(
    `device-register:${parsed.data.installationId}`,
    5,
    10 * 60 * 1000,
  );
  if (!allowed) {
    return NextResponse.json(
      { code: "rate_limited", message: "Zu viele Registrierungen. Bitte später erneut." },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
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
