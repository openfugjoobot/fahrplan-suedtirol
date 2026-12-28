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
import { withStats } from "@/server/stats/withStats";
import { trackPush } from "@/server/stats/track";
import { isSafePushEndpoint } from "@/lib/pushEndpoint";

export const dynamic = "force-dynamic";

const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z
      .string()
      .url()
      .refine(isSafePushEndpoint, "Push-Endpunkt muss eine oeffentliche https-Adresse sein"),
    keys: z.object({
      p256dh: z.string().min(1).max(200),
      auth: z.string().min(1).max(100),
    }),
  }),
  locale: z.enum(LOCALES),
});

const unsubscribeSchema = z.object({
  endpoint: z
    .string()
    .url()
    .refine(isSafePushEndpoint, "Push-Endpunkt muss eine oeffentliche https-Adresse sein"),
});

function internalError(error: unknown, locale: Locale): NextResponse {
  console.error("push api error", error);
  return NextResponse.json(
    { code: "internal", message: getMessages(locale)["error.unexpected"] },
    { status: 500 },
  );
}

/** Oeffentlicher VAPID-Schluessel fuer das Abo im Browser. */
async function handleGet() {
  return noStoreJson({ publicKey: getVapidPublicKey() });
}

/** Push-Abo (Subscription + Sprache) speichern. */
async function handlePost(request: NextRequest) {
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
    trackPush("subscribe");
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}

/** Push-Abo entfernen. */
async function handleDelete(request: NextRequest) {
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
    trackPush("unsubscribe");
    return noStoreJson({ ok: true });
  } catch (error) {
    return internalError(error, locale);
  }
}

export const GET = withStats("push", handleGet);
export const POST = withStats("push", handlePost);
export const DELETE = withStats("push", handleDelete);
