import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { validationError } from "@/lib/http";
import {
  createDeviceStore,
  credentialMatches,
  deleteDevice,
  findDevice,
  updateDevice,
} from "@/server/push/devices";
import { consume } from "@/server/push/rateLimit";
import { withStats } from "@/server/stats/withStats";
import { trackDevice } from "@/server/stats/track";

/*
  `PATCH` und `DELETE` auf eine bestehende Registrierung.

  Beides verlangt `Authorization: Bearer <credential>`. Ohne diese Pruefung
  koennte jeder mit einer geratenen `deviceId` ein fremdes Geraet stumm
  schalten — die `deviceId` ist eine UUID, aber ein Geheimnis ist sie nicht.
*/

const Patch = z.object({
  pushToken: z.string().min(1).max(4096).optional(),
  locale: z.enum(LOCALES).optional(),
  appVersion: z.string().min(1).max(64).optional(),
});

function noStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function localeOf(value: unknown): Locale {
  const guess = (value as { locale?: string } | null)?.locale;
  return guess === "it" || guess === "en" || guess === "de" ? guess : DEFAULT_LOCALE;
}

function bearer(request: NextRequest): string | null {
  const header = request.headers.get("authorization");
  if (!header?.toLowerCase().startsWith("bearer ")) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function handlePatch(
  request: NextRequest,
  context: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await context.params;
  const raw: unknown = await request.json().catch(() => null);
  const parsed = Patch.safeParse(raw);
  if (!parsed.success) return validationError(parsed.error, localeOf(raw));

  const allowed = await consume(`device-update:${deviceId}`, 30, 10 * 60 * 1000);
  if (!allowed) return noStore({ code: "rate_limited", message: "Zu viele Aktualisierungen." }, 429);

  const store = createDeviceStore();
  const device = await findDevice(store, deviceId);
  if (!device) return noStore({ code: "not_found", message: "Gerät nicht gefunden." }, 404);

  const credential = bearer(request);
  if (!credential || !credentialMatches(device, credential)) {
    return noStore({ code: "unauthorized", message: "Geräte-Credential fehlt oder ist falsch." }, 401);
  }

  const updated = await updateDevice(store, deviceId, parsed.data);
  if (!updated) return noStore({ code: "not_found", message: "Gerät nicht gefunden." }, 404);
  trackDevice("update");
  return noStore({ ok: true, updatedAt: updated.updatedAt });
}

async function handleDelete(
  request: NextRequest,
  context: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await context.params;

  const allowed = await consume(`device-delete:${deviceId}`, 30, 10 * 60 * 1000);
  if (!allowed) return noStore({ code: "rate_limited", message: "Zu viele Abmeldungen." }, 429);

  const store = createDeviceStore();
  const device = await findDevice(store, deviceId);
  if (!device) return noStore({ code: "not_found", message: "Gerät nicht gefunden." }, 404);

  const credential = bearer(request);
  if (!credential || !credentialMatches(device, credential)) {
    return noStore({ code: "unauthorized", message: "Geräte-Credential fehlt oder ist falsch." }, 401);
  }

  await deleteDevice(store, deviceId);
  trackDevice("delete");
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export const PATCH = withStats("devices/[deviceId]", handlePatch);
export const DELETE = withStats("devices/[deviceId]", handleDelete);
