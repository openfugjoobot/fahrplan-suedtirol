import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { LOCALES, type Locale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { localeFromRequest, noStoreJson, validationError } from "@/lib/http";
import {
  getVapidPublicKey,
  removePushSubscription,
  savePushSubscription,
} from "@/server/push/subscriptions";

export const dynamic = "force-dynamic";

const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
  locale: z.enum(LOCALES),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

function internalError(error: unknown, locale: Locale): NextResponse {
  console.error("push api error", error);
  return NextResponse.json(
    { code: "internal", message: getMessages(locale)["error.unexpected"] },
    { status: 500 },
  );
}

/** Oeffentlicher VAPID-Schluessel fuer das Abo im Browser. */
export async function GET() {
  return noStoreJson({ publicKey: getVapidPublicKey() });
}

/** Push-Abo (Subscription + Sprache) speichern. */
export async function POST(request: NextRequest) {
  const locale = localeFromRequest(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return validationError(subscribeSchema.safeParse({}).error!, locale);
  }
  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error, locale);
  try {
    await savePushSubscription({
      endpoint: parsed.data.subscription.endpoint,
      keys: parsed.data.subscription.keys,
      locale: parsed.data.locale,
    });
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}

/** Push-Abo entfernen. */
export async function DELETE(request: NextRequest) {
  const locale = localeFromRequest(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return validationError(unsubscribeSchema.safeParse({}).error!, locale);
  }
  const parsed = unsubscribeSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error, locale);
  try {
    await removePushSubscription(parsed.data.endpoint);
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}
