import type { Locale } from "@/i18n/config";

export type MessagePushState =
  | "on"
  | "off"
  | "denied"
  | "unsupported"
  | "install"
  | "error";

export type MessagePushSupport = "supported" | "unsupported" | "install";

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ipadOs = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  return /iPhone|iPad|iPod/.test(ua) || ipadOs;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

export function messagePushSupport(): MessagePushSupport {
  if (typeof window === "undefined" || typeof navigator === "undefined") return "unsupported";
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return "unsupported";
  }
  // iOS erlaubt Web Push nur fuer zum Home-Bildschirm hinzugefuegte PWAs.
  if (isIos() && !isStandalone()) return "install";
  return "supported";
}

/** VAPID-Schluessel (URL-safe Base64) in die Bytes fuer PushManager.subscribe. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalised = `${base64}${padding}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalised);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function existingSubscription(): Promise<PushSubscription | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

export async function currentMessagePushState(): Promise<MessagePushState> {
  const support = messagePushSupport();
  if (support !== "supported") return support;
  if (Notification.permission === "denied") return "denied";
  try {
    return (await existingSubscription()) ? "on" : "off";
  } catch {
    return "off";
  }
}

export async function enableMessagePush(locale: Locale): Promise<MessagePushState> {
  const support = messagePushSupport();
  if (support !== "supported") return support;
  try {
    if (Notification.permission === "denied") return "denied";
    if (Notification.permission !== "granted") {
      const permission = await Notification.requestPermission();
      if (permission === "denied") return "denied";
      if (permission !== "granted") return "off";
    }

    const configResponse = await fetch(`/api/push?locale=${locale}`);
    if (!configResponse.ok) return "error";
    const config = (await configResponse.json()) as { publicKey?: string | null };
    if (!config.publicKey) return "unsupported";

    let registration = await navigator.serviceWorker.getRegistration();
    if (!registration) registration = await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey),
      });
    }
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return "error";

    const response = await fetch(`/api/push?locale=${locale}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: {
          endpoint: json.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
        },
        locale,
      }),
    });
    if (!response.ok) return "error";
    return "on";
  } catch (error) {
    if ((error as { name?: string }).name === "NotAllowedError") return "denied";
    return "error";
  }
}

export async function disableMessagePush(): Promise<MessagePushState> {
  try {
    const subscription = await existingSubscription();
    if (!subscription) return "off";
    await fetch("/api/push", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    }).catch(() => {
      /* Lokal trotzdem abmelden; der Server raeumt spaeter beim Versand auf. */
    });
    await subscription.unsubscribe();
    return "off";
  } catch {
    return "error";
  }
}
