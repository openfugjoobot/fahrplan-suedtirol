import type { Locale } from "@/i18n/config";
import { isSafePushEndpoint } from "@/lib/pushEndpoint";
import {
  PUSH_RETENTION_MS,
  createPushStore,
  pushSubscriptionKey,
  type PushStore,
  type PushSubscriptionRecord,
} from "./store";

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  locale: Locale;
}

export function getVapidPublicKey(): string | null {
  const key = process.env.VAPID_PUBLIC_KEY?.trim();
  return key || null;
}

function pruneNotified(
  notified: Record<string, number>,
  known: Record<string, number>,
  now: number,
): void {
  for (const [id, at] of Object.entries(notified)) {
    if (!(id in known) && now - at > PUSH_RETENTION_MS) delete notified[id];
  }
}

export async function savePushSubscription(
  input: PushSubscriptionInput,
  deps: { store?: PushStore; now?: () => number } = {},
): Promise<void> {
  /*
    Zweite Pruefung neben dem Zod-Schema der Route: Diese Funktion ist der
    einzige Weg in den Store, und der Dispatch ruft spaeter genau diese Adresse
    auf. Wer hier vorbeikommt, soll nicht auf die Route angewiesen sein.
  */
  if (!isSafePushEndpoint(input.endpoint)) {
    throw new Error("Push-Endpunkt ist keine oeffentliche https-Adresse");
  }
  const store = deps.store ?? createPushStore();
  const now = (deps.now ?? Date.now)();
  const data = await store.read();
  const key = pushSubscriptionKey(input.endpoint);
  const existing = data.subscriptions[key];
  const notified = existing?.notified ?? {};
  // Bereits bekannte Meldungen nicht an neue Abos nachschicken.
  for (const id of Object.keys(data.known)) {
    if (!(id in notified)) notified[id] = now;
  }
  pruneNotified(notified, data.known, now);

  const record: PushSubscriptionRecord = {
    endpoint: input.endpoint,
    keys: { p256dh: input.keys.p256dh, auth: input.keys.auth },
    locale: input.locale,
    createdAt: existing?.createdAt ?? now,
    notified,
  };
  data.subscriptions[key] = record;
  await store.write(data);
}

export async function removePushSubscription(
  endpoint: string,
  deps: { store?: PushStore } = {},
): Promise<void> {
  const store = deps.store ?? createPushStore();
  const data = await store.read();
  const key = pushSubscriptionKey(endpoint);
  if (!(key in data.subscriptions)) return;
  delete data.subscriptions[key];
  await store.write(data);
}
