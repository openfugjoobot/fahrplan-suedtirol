import * as webpush from "web-push";
import type { PushSendResult } from "./dispatch";
import type { PushSubscriptionRecord } from "./store";

export interface VapidConfig {
  subject: string;
  publicKey: string;
  privateKey: string;
}

/** VAPID-Schluessel aus der Umgebung; ohne sie kann nichts verschickt werden. */
export function vapidConfig(): VapidConfig | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  return {
    subject: process.env.VAPID_SUBJECT?.trim() || "https://fahrplan-suedtirol.vercel.app",
    publicKey,
    privateKey,
  };
}

export async function sendPushNotification(
  subscription: PushSubscriptionRecord,
  payload: string,
): Promise<PushSendResult> {
  const vapid = vapidConfig();
  if (!vapid) {
    console.error("push: VAPID keys missing");
    return "error";
  }
  try {
    await webpush.sendNotification(
      { endpoint: subscription.endpoint, keys: subscription.keys },
      payload,
      { vapidDetails: vapid, TTL: 3600, urgency: "high" },
    );
    return "ok";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    // Abo ist beim Pushdienst nicht mehr vorhanden: aus dem Speicher entfernen.
    if (status === 404 || status === 410) return "gone";
    console.error("push: send failed", status ?? (error as Error).message);
    return "error";
  }
}
