import type { TrafficMessage, Priority } from "@/domain/message";
import { appPath, type Locale } from "@/i18n/config";
import { getMessages as getCatalog } from "@/i18n/messages";
import type { PushSubscriptionRecord, PushStore } from "./store";
import { PUSH_RETENTION_MS } from "./store";
import type { DeviceRecord, DeviceStore } from "./devices";

/** Welche Meldungen eine Benachrichtigung ausloesen. */
export const PUSH_PRIORITIES: ReadonlySet<Priority> = new Set(["high", "veryHigh"]);

const LOCALES: Locale[] = ["de", "it", "en"];

export type PushSendResult = "ok" | "gone" | "error";

export interface DispatchDeps {
  store: PushStore;
  fetchMessages: (locale: Locale) => Promise<TrafficMessage[]>;
  send: (subscription: PushSubscriptionRecord, payload: string) => Promise<PushSendResult>;
  /**
   * Native Geraete (FCM). Ohne Store bleibt der Versand an Browser-Abos
   * unveraendert — Web-Push darf nicht davon abhaengen.
   */
  deviceStore?: DeviceStore;
  sendDevice?: (device: DeviceRecord, data: Record<string, string>) => Promise<PushSendResult>;
  now?: () => number;
}

export interface DispatchResult {
  seeded: boolean;
  sent: number;
  removed: number;
  failed: number;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'");
}

function plainText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Inhalt einer Meldung als Schluessel-Werte fuer FCM (data-only). Android
 * baut die Notification daraus selbst; Texte bleiben beim Server, damit die
 * Sprache aus der Registrierung gilt.
 */
export function buildPushData(message: TrafficMessage, locale: Locale): Record<string, string> {
  const payload = JSON.parse(buildPushPayload(message, locale)) as {
    title: string;
    body: string;
    url: string;
    tag: string;
  };
  return { title: payload.title, body: payload.body, url: payload.url, tag: payload.tag };
}

export function buildPushPayload(message: TrafficMessage, locale: Locale): string {
  const catalog = getCatalog(locale);
  const title = message.subject || message.title || catalog["messages.title"];
  const body = plainText(message.html) || message.title || title;
  return JSON.stringify({
    title,
    body: truncate(body, 140),
    url: `/${appPath(locale)}?messages=1`,
    tag: message.id,
  });
}

/**
 * Prueft die EFA-Meldungen und schickt neue wichtige Meldungen an alle Abos.
 * Der erste Lauf nach dem Einschalten markiert nur den Altbestand (kein
 * Benachrichtigungsregen). Danach merkt sich jedes Abo die IDs, die es
 * bekommen hat; so wird eine fehlgeschlagene Zustellung beim naechsten Lauf
 * erneut versucht, ohne andere Abos doppelt zu benachrichtigen.
 */
export async function dispatchMessagePushes(deps: DispatchDeps): Promise<DispatchResult> {
  const { store, fetchMessages, send } = deps;
  const now = (deps.now ?? Date.now)();
  const data = await store.read();

  const fetched = await Promise.all(
    LOCALES.map(async (locale) => [locale, await fetchMessages(locale)] as const),
  );
  const byLocale = new Map<Locale, TrafficMessage[]>();
  const currentIds = new Set<string>();
  for (const [locale, messages] of fetched) {
    const important = messages.filter((message) => PUSH_PRIORITIES.has(message.priority));
    byLocale.set(locale, important);
    for (const message of important) currentIds.add(message.id);
  }

  let dirty = false;
  const prune = (map: Record<string, number>) => {
    for (const [id, at] of Object.entries(map)) {
      if (now - at > PUSH_RETENTION_MS && !currentIds.has(id)) {
        delete map[id];
        dirty = true;
      }
    }
  };

  for (const id of currentIds) {
    if (!(id in data.known)) {
      data.known[id] = now;
      dirty = true;
    }
  }
  prune(data.known);

  const result: DispatchResult = { seeded: false, sent: 0, removed: 0, failed: 0 };

  const deviceData = deps.deviceStore ? await deps.deviceStore.read() : null;

  if (!data.seeded) {
    data.seeded = true;
    for (const subscription of Object.values(data.subscriptions)) {
      for (const id of currentIds) subscription.notified[id] = now;
      prune(subscription.notified);
    }
    if (deviceData) {
      for (const device of Object.values(deviceData.devices)) {
        for (const id of currentIds) device.notified[id] = now;
        prune(device.notified);
      }
      await deps.deviceStore?.write(deviceData);
    }
    await store.write(data);
    return { ...result, seeded: true };
  }

  for (const [key, subscription] of Object.entries(data.subscriptions)) {
    /*
      Streng nacheinander, bewusst.

      Jeder `send` ist ein Netz-Rundlauf (100–500 ms). Bei N Abos und M
      Meldungen waechst die Laufzeit linear: 1000 Abos waeren rund fuenf
      Minuten. Das ist heute vertretbar — die Lease (COMPANION_LEASE_MS)
      verhindert, dass zwei Laeufe gleichzeitig schreiben, und der Workflow
      startet alle zehn Minuten. Wird die Zahl der Abos groesser, ist hier die
      Stelle: begrenzte Parallelitaet (etwa acht gleichzeitig) plus eine
      Deadline pro Lauf, nicht unbegrenztes Promise.all — Push-Dienste drosseln
      sonst mit 429.
    */
    prune(subscription.notified);
    const messages = byLocale.get(subscription.locale) ?? [];
    let gone = false;
    for (const message of messages) {
      if (message.id in subscription.notified) continue;
      const outcome = await send(subscription, buildPushPayload(message, subscription.locale));
      if (outcome === "gone") {
        delete data.subscriptions[key];
        result.removed += 1;
        dirty = true;
        gone = true;
        break;
      }
      if (outcome === "ok") {
        subscription.notified[message.id] = now;
        result.sent += 1;
        dirty = true;
      } else {
        result.failed += 1;
      }
    }
    if (gone) continue;
  }

  if (deviceData && deps.sendDevice) {
    let devicesDirty = false;
    for (const [deviceId, device] of Object.entries(deviceData.devices)) {
      prune(device.notified);
      const messages = byLocale.get(device.locale) ?? [];
      let gone = false;
      for (const message of messages) {
        if (message.id in device.notified) continue;
        const outcome = await deps.sendDevice(device, buildPushData(message, device.locale));
        if (outcome === "gone") {
          delete deviceData.devices[deviceId];
          result.removed += 1;
          devicesDirty = true;
          gone = true;
          break;
        }
        if (outcome === "ok") {
          device.notified[message.id] = now;
          result.sent += 1;
          devicesDirty = true;
        } else {
          result.failed += 1;
        }
      }
      if (gone) continue;
    }
    if (devicesDirty) await deps.deviceStore?.write(deviceData);
  }

  if (dirty) await store.write(data);
  return result;
}
