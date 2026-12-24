import { appPath, type Locale } from "@/i18n/config";
import { getMessages } from "@/server/usecases/messages";
import { dispatchMessagePushes, type DispatchResult } from "./dispatch";
import { createPushStore } from "./store";
import { sendPushNotification } from "./send";
import { createDeviceStore } from "./devices";
import { sendFcm } from "./fcm";

/** Produktiver Prueflauf: echte EFA-Meldungen, echter Store, echter Versand. */
export async function runPushDispatch(): Promise<DispatchResult> {
  return dispatchMessagePushes({
    store: createPushStore(),
    fetchMessages: (locale) => getMessages(locale),
    send: sendPushNotification,
    // Fehlt der Service Account, meldet der FCM-Versand „error“ und die
    // Browser-Abos bekommen ihre Meldung trotzdem.
    deviceStore: createDeviceStore(),
    sendDevice: sendFcm,
  });
}

export interface PushTestResult {
  sent: number;
  failed: number;
  removed: number;
}

/** Testnachricht an alle gespeicherten Abos (manueller Lauf). */
export async function runPushTest(): Promise<PushTestResult> {
  const store = createPushStore();
  const data = await store.read();
  const urls: Record<Locale, string> = {
    de: `/${appPath("de")}?messages=1`,
    it: `/${appPath("it")}?messages=1`,
    en: `/${appPath("en")}?messages=1`,
  };
  const tag = `test-${Date.now()}`;
  let sent = 0;
  let failed = 0;
  let removed = 0;
  let dirty = false;

  for (const [key, subscription] of Object.entries(data.subscriptions)) {
    const payload = JSON.stringify({
      title: "Test-Benachrichtigung",
      body: "Push funktioniert – fahrplan·südtirol",
      url: urls[subscription.locale] ?? urls.de,
      tag,
    });
    const result = await sendPushNotification(subscription, payload);
    if (result === "ok") {
      sent += 1;
    } else if (result === "gone") {
      delete data.subscriptions[key];
      removed += 1;
      dirty = true;
    } else {
      failed += 1;
    }
  }
  if (dirty) await store.write(data);
  return { sent, failed, removed };
}
