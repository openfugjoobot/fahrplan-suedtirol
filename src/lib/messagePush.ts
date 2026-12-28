import type { Locale } from "@/i18n/config";
import {
  STORAGE_KEYS,
  getStoredItem,
  removeStoredItem,
  setStoredItem,
} from "@/lib/storageKeys";

export type MessagePushState =
  | "on"
  | "off"
  | "denied"
  | "unsupported"
  | "install"
  | "error";

export type MessagePushSupport = "supported" | "unsupported" | "install";

/** Merkt sich, dass der Nutzer Push in den Einstellungen bewusst ausgeschaltet hat. */
const PUSH_OPT_OUT_KEY = STORAGE_KEYS.pushDisabled;

let lastError = "";

function pushOptedOut(): boolean {
  return getStoredItem(PUSH_OPT_OUT_KEY) === "1";
}

function setPushOptedOut(out: boolean): void {
  if (out) setStoredItem(PUSH_OPT_OUT_KEY, "1");
  else removeStoredItem(PUSH_OPT_OUT_KEY);
}

/** Letzter Fehlertext fuer die Anzeige in den Einstellungen (Diagnose). */
export function messagePushLastError(): string {
  return lastError;
}

function setError(error: unknown): MessagePushState {
  const detail =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : "unbekannt";
  lastError = detail.slice(0, 160);
  /*
    Kein `console.error` im Produktivbetrieb: das lief im Browser des Nutzers
    und war das einzige Client-Log der App. Der Fehlerzustand steht ohnehin in
    `lastError` und wird in der Oberflaeche angezeigt.
  */
  if (process.env.NODE_ENV !== "production") console.error("message push:", detail);
  return "error";
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function sameKey(existing: ArrayBuffer | null | undefined, wanted: Uint8Array): boolean {
  if (!existing) return false;
  const bytes = new Uint8Array(existing);
  return bytes.length === wanted.length && bytes.every((value, index) => value === wanted[index]);
}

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

/**
 * Endpunkt des bestehenden Push-Abos — der Schluessel, unter dem der
 * Fahrtbegleiter am Server haengt. `null`, wenn (noch) kein Abo besteht.
 */
export async function currentPushEndpoint(): Promise<string | null> {
  try {
    const subscription = await existingSubscription();
    return subscription?.endpoint ?? null;
  } catch {
    return null;
  }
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
  lastError = "";
  const support = messagePushSupport();
  if (support !== "supported") return support;
  setPushOptedOut(false);
  try {
    if (Notification.permission === "denied") return "denied";
    if (Notification.permission !== "granted") {
      const permission = await Notification.requestPermission();
      if (permission === "denied") return "denied";
      if (permission !== "granted") return "off";
    }

    const configResponse = await fetch(`/api/push?locale=${locale}`);
    if (!configResponse.ok) return setError(`Server ${configResponse.status}`);
    const config = (await configResponse.json()) as { publicKey?: string | null };
    if (!config.publicKey) return "unsupported";

    // `ready` liefert erst eine Registration mit aktivem Worker. Bei einem
    // gerade aktualisierten Worker kann `getRegistration()` schon existieren,
    // waehrend `active` noch leer ist — subscribe scheitert dann.
    const registration = await navigator.serviceWorker.ready;
    const key = urlBase64ToUint8Array(config.publicKey);

    let subscription = await registration.pushManager.getSubscription();
    if (subscription && !sameKey(subscription.options?.applicationServerKey, key)) {
      // Altes Abo mit anderem Schluessel: verwerfen und neu anlegen.
      await subscription.unsubscribe();
      subscription = null;
    }
    if (!subscription) {
      try {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
      } catch (error) {
        if ((error as { name?: string }).name !== "InvalidStateError") throw error;
        const stale = await registration.pushManager.getSubscription();
        if (stale) await stale.unsubscribe();
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
      }
    }

    const json = subscription.toJSON();
    const p256dhKey = subscription.getKey("p256dh");
    const authKey = subscription.getKey("auth");
    const endpoint = json.endpoint ?? subscription.endpoint;
    const p256dh = json.keys?.p256dh ?? (p256dhKey ? bytesToBase64Url(new Uint8Array(p256dhKey)) : "");
    const auth = json.keys?.auth ?? (authKey ? bytesToBase64Url(new Uint8Array(authKey)) : "");
    if (!endpoint || !p256dh || !auth) {
      return setError("Subscription ohne Schluessel");
    }

    const response = await fetch(`/api/push?locale=${locale}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: { endpoint, keys: { p256dh, auth } },
        locale,
      }),
    });
    if (!response.ok) return setError(`Server ${response.status}`);
    return "on";
  } catch (error) {
    if ((error as { name?: string }).name === "NotAllowedError") return "denied";
    return setError(error);
  }
}

export async function disableMessagePush(): Promise<MessagePushState> {
  setPushOptedOut(true);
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

/**
 * Beim Start zusammen mit der Standortabfrage: Push-Berechtigung anfragen
 * und bei Zustimmung gleich ein Abo anlegen. Wer Push in den
 * Einstellungen bewusst ausgeschaltet hat, wird nicht wieder gefragt.
 */
export async function requestMessagePushOnStart(locale: Locale): Promise<MessagePushState> {
  if (pushOptedOut()) return "off";
  const support = messagePushSupport();
  if (support !== "supported") return support;
  try {
    if (Notification.permission === "denied") return "denied";
    if (Notification.permission === "default") {
      const permission = await Notification.requestPermission();
      if (permission === "denied") return "denied";
      if (permission !== "granted") return "off";
    }
    // Bestehendes Abo nicht bei jedem Start erneut speichern.
    if (await existingSubscription()) return "on";
    return await enableMessagePush(locale);
  } catch (error) {
    if ((error as { name?: string }).name === "NotAllowedError") return "denied";
    return "off";
  }
}
