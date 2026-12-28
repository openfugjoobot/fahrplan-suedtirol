import { describe, expect, it, vi } from "vitest";
import type { TrafficMessage } from "@/domain/message";
import { testHtml } from "@/test/sanitized";
import type { Locale } from "@/i18n/config";
import {
  emptyPushStore,
  pushSubscriptionKey,
  type PushStore,
  type PushStoreData,
  type PushSubscriptionRecord,
} from "../store";
import {
  buildPushPayload,
  dispatchMessagePushes,
  type PushSendResult,
} from "../dispatch";

class MemoryStore implements PushStore {
  data: PushStoreData;
  writes = 0;

  constructor(data: PushStoreData = emptyPushStore()) {
    this.data = structuredClone(data);
  }

  async read() {
    return structuredClone(this.data);
  }

  async write(data: PushStoreData) {
    this.writes += 1;
    this.data = structuredClone(data);
  }
}

function message(overrides: Partial<TrafficMessage> = {}): TrafficMessage {
  return {
    id: "m-1",
    type: "lineInfo",
    subject: "Streckensperre",
    title: "Streckensperre",
    html: testHtml("<p>Die Linie 120 fällt aus.</p>"),
    priority: "high",
    provider: "STA",
    lines: ["120"],
    ...overrides,
  };
}

function subscription(
  endpoint: string,
  locale: Locale = "de",
  extra: Partial<PushSubscriptionRecord> = {},
): PushSubscriptionRecord {
  return {
    endpoint,
    keys: { p256dh: "p", auth: "a" },
    locale,
    createdAt: 1,
    notified: {},
    ...extra,
  };
}

function storeWith(subs: PushSubscriptionRecord[], extra: Partial<PushStoreData> = {}) {
  return new MemoryStore({
    ...emptyPushStore(),
    subscriptions: Object.fromEntries(subs.map((sub) => [pushSubscriptionKey(sub.endpoint), sub])),
    ...extra,
  });
}

function localizedFetch(de: TrafficMessage[], it: TrafficMessage[] = de, en: TrafficMessage[] = de) {
  return vi.fn(async (locale: Locale) => (locale === "it" ? it : locale === "en" ? en : de));
}

describe("Push-Meldungen", () => {
  it("markiert beim ersten Lauf den Altbestand, ohne zu senden", async () => {
    const store = storeWith([subscription("https://push.example/a")]);
    const send = vi.fn(async (): Promise<PushSendResult> => "ok");
    const old = message({ id: "alt", priority: "veryHigh" });
    const normal = message({ id: "normal", priority: "normal" });

    const result = await dispatchMessagePushes({
      store,
      fetchMessages: localizedFetch([old, normal]),
      send,
      now: () => 1000,
    });

    expect(result).toEqual({ seeded: true, sent: 0, removed: 0, failed: 0 });
    expect(send).not.toHaveBeenCalled();
    expect(store.data.seeded).toBe(true);
    expect(Object.keys(store.data.known)).toEqual(["alt"]);
    const saved = Object.values(store.data.subscriptions)[0];
    expect(saved.notified).toEqual({ alt: 1000 });
  });

  it("sendet nur neue wichtige Meldungen an Abos in ihrer Sprache", async () => {
    const deSub = subscription("https://push.example/de", "de", { notified: { alt: 1 } });
    const itSub = subscription("https://push.example/it", "it", { notified: { alt: 1 } });
    const store = storeWith([deSub, itSub], {
      seeded: true,
      known: { alt: 1 },
    });
    const messagesDe = [
      message({ id: "alt" }),
      message({ id: "neu", subject: "Sperre am Bahnhof" }),
      message({ id: "normal", priority: "normal", subject: "Linieninfo" }),
    ];
    const messagesIt = [
      message({ id: "alt" }),
      message({ id: "neu", subject: "Chiusura stazione" }),
      message({ id: "normal", priority: "normal", subject: "Info linea" }),
    ];
    const sent: Array<{ endpoint: string; payload: string }> = [];
    const send = vi.fn(async (sub: PushSubscriptionRecord, payload: string) => {
      sent.push({ endpoint: sub.endpoint, payload });
      return "ok" as const;
    });

    const result = await dispatchMessagePushes({
      store,
      fetchMessages: localizedFetch(messagesDe, messagesIt),
      send,
      now: () => 2000,
    });

    expect(result).toEqual({ seeded: false, sent: 2, removed: 0, failed: 0 });
    expect(sent).toHaveLength(2);
    const dePayload = JSON.parse(sent.find((s) => s.endpoint.endsWith("/de"))!.payload);
    const itPayload = JSON.parse(sent.find((s) => s.endpoint.endsWith("/it"))!.payload);
    expect(dePayload.title).toBe("Sperre am Bahnhof");
    expect(dePayload.url).toBe("/de/fahrplan?messages=1");
    expect(dePayload.body).toBe("Die Linie 120 fällt aus.");
    expect(itPayload.title).toBe("Chiusura stazione");
    expect(itPayload.url).toBe("/it/orari?messages=1");
    expect(store.data.subscriptions[pushSubscriptionKey("https://push.example/de")].notified.neu).toBe(2000);
  });

  it("entfernt Abos, die der Pushdienst als ungueltig meldet", async () => {
    const alive = subscription("https://push.example/alive", "de", { notified: { alt: 1 } });
    const dead = subscription("https://push.example/dead", "de", { notified: { alt: 1 } });
    const store = storeWith([alive, dead], { seeded: true, known: { alt: 1 } });
    const send = vi.fn(async (sub: PushSubscriptionRecord): Promise<PushSendResult> =>
      sub.endpoint.endsWith("/dead") ? "gone" : "ok",
    );

    const result = await dispatchMessagePushes({
      store,
      fetchMessages: localizedFetch([message({ id: "neu" })]),
      send,
      now: () => 3000,
    });

    expect(result).toEqual({ seeded: false, sent: 1, removed: 1, failed: 0 });
    expect(Object.values(store.data.subscriptions).map((s) => s.endpoint)).toEqual([
      "https://push.example/alive",
    ]);
  });

  it("versucht eine fehlgeschlagene Zustellung beim naechsten Lauf erneut", async () => {
    const sub = subscription("https://push.example/a", "de", { notified: { alt: 1 } });
    const store = storeWith([sub], { seeded: true, known: { alt: 1 } });
    let outcome: PushSendResult = "error";
    const send = vi.fn(async () => outcome);
    const deps = {
      store,
      fetchMessages: localizedFetch([message({ id: "neu" })]),
      send,
      now: () => 4000,
    };

    const first = await dispatchMessagePushes(deps);
    expect(first).toEqual({ seeded: false, sent: 0, removed: 0, failed: 1 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(store.data.subscriptions[pushSubscriptionKey("https://push.example/a")].notified.neu).toBeUndefined();

    outcome = "ok";
    const second = await dispatchMessagePushes(deps);
    expect(second).toEqual({ seeded: false, sent: 1, removed: 0, failed: 0 });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("schreibt nicht, wenn es nichts Neues gibt", async () => {
    const sub = subscription("https://push.example/a", "de", { notified: { alt: 1 } });
    const store = storeWith([sub], { seeded: true, known: { alt: 1 } });
    const result = await dispatchMessagePushes({
      store,
      fetchMessages: localizedFetch([message({ id: "alt" })]),
      send: vi.fn(async (): Promise<PushSendResult> => "ok"),
      now: () => 5000,
    });
    expect(result).toEqual({ seeded: false, sent: 0, removed: 0, failed: 0 });
    expect(store.writes).toBe(0);
  });

  it("baut die Nutzlast mit Betreff, Text und Link", () => {
    const payload = JSON.parse(
      buildPushPayload(
        message({ subject: "Umleitung", html: testHtml("<p>Linie <strong>7A</strong> &amp; 7B</p>") }),
        "de",
      ),
    );
    expect(payload).toMatchObject({
      title: "Umleitung",
      body: "Linie 7A & 7B",
      url: "/de/fahrplan?messages=1",
    });
  });
});
