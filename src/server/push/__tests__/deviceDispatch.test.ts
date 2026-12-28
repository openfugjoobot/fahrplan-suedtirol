import { describe, expect, it } from "vitest";
import type { TrafficMessage } from "@/domain/message";
import { testHtml } from "@/test/sanitized";
import { emptyPushStore, type PushStore, type PushStoreData } from "../store";
import { emptyDeviceStore, type DeviceRecord, type DeviceStore, type DeviceStoreData } from "../devices";
import { dispatchMessagePushes, type PushSendResult } from "../dispatch";

/*
  Native Geraete im selben Lauf wie die Browser-Abos: Der Altbestand wird nur
  markiert, neue wichtige Meldungen gehen je Geraet einmal raus, ein totes
  Token entfernt nur sein eigenes Geraet.
*/

class MemoryPushStore implements PushStore {
  constructor(public data: PushStoreData = emptyPushStore()) {}
  async read() {
    return structuredClone(this.data);
  }
  async write(data: PushStoreData) {
    this.data = structuredClone(data);
  }
}

class MemoryDeviceStore implements DeviceStore {
  constructor(public data: DeviceStoreData = emptyDeviceStore()) {}
  async read() {
    return structuredClone(this.data);
  }
  async write(data: DeviceStoreData) {
    this.data = structuredClone(data);
  }
}

function message(id: string, priority: TrafficMessage["priority"] = "high"): TrafficMessage {
  return {
    id,
    type: "lineInfo",
    subject: "Streckensperre",
    title: "Streckensperre",
    html: testHtml("<p>Die Linie 120 fällt aus.</p>"),
    priority,
    provider: "STA",
    lines: ["120"],
  };
}

function device(id: string, overrides: Partial<DeviceRecord> = {}): DeviceRecord {
  return {
    deviceId: id,
    installationId: `inst-${id}`,
    platform: "android",
    pushToken: `token-${id}`,
    locale: "de",
    appVersion: "1.0",
    credentialHash: "hash",
    createdAt: 1,
    updatedAt: 1,
    notified: {},
    ...overrides,
  };
}

function deps(options: {
  messages: TrafficMessage[];
  devices: DeviceRecord[];
  sendDevice?: (device: DeviceRecord, data: Record<string, string>) => Promise<PushSendResult>;
}) {
  const store = new MemoryPushStore();
  const deviceStore = new MemoryDeviceStore({
    devices: Object.fromEntries(options.devices.map((entry) => [entry.deviceId, entry])),
  });
  const sentTo: Array<{ device: string; data: Record<string, string> }> = [];

  return {
    store,
    deviceStore,
    sentTo,
    run: (messages = options.messages) =>
      dispatchMessagePushes({
        store,
        deviceStore,
        fetchMessages: async () => messages,
        send: async () => "ok",
        sendDevice:
          options.sendDevice ??
          (async (target, data) => {
            sentTo.push({ device: target.deviceId, data });
            return "ok";
          }),
        now: () => 1000,
      }),
  };
}

describe("Push an native Geräte", () => {
  it("markiert beim ersten Lauf nur den Altbestand", async () => {
    const test = deps({ messages: [message("alt")], devices: [device("a")] });

    const result = await test.run();

    expect(result).toEqual({ seeded: true, sent: 0, removed: 0, failed: 0 });
    expect(test.deviceStore.data.devices.a.notified).toEqual({ alt: 1000 });
    expect(test.sentTo).toHaveLength(0);
  });

  it("schickt neue wichtige Meldungen einmal je Gerät, in dessen Sprache", async () => {
    const test = deps({
      messages: [],
      devices: [device("a"), device("b", { locale: "it" })],
    });
    await test.run([]);

    const result = await test.run([message("neu"), message("unwichtig", "normal")]);

    expect(result.sent).toBe(2);
    expect(test.sentTo.map((entry) => entry.device).sort()).toEqual(["a", "b"]);
    expect(test.sentTo[0].data.tag).toBe("neu");
    expect(test.sentTo[0].data.url).toContain("messages=1");

    // Zweiter Lauf: dieselbe Meldung geht nicht noch einmal raus.
    test.sentTo.length = 0;
    const again = await test.run([message("neu")]);
    expect(again.sent).toBe(0);
    expect(test.sentTo).toHaveLength(0);
  });

  it("entfernt nur das Gerät mit totem Token", async () => {
    const test = deps({
      messages: [],
      devices: [device("tot"), device("lebt")],
    });
    await test.run([]);

    const result = await dispatchMessagePushes({
      store: test.store,
      deviceStore: test.deviceStore,
      fetchMessages: async () => [message("neu")],
      send: async () => "ok",
      sendDevice: async (target) => (target.deviceId === "tot" ? "gone" : "ok"),
      now: () => 1000,
    });

    expect(result.removed).toBe(1);
    expect(result.sent).toBe(1);
    expect(Object.keys(test.deviceStore.data.devices)).toEqual(["lebt"]);
  });

  it("lässt Browser-Abos unberührt, wenn kein Gerätespeicher dabei ist", async () => {
    const store = new MemoryPushStore({
      seeded: true,
      known: {},
      subscriptions: {
        s1: {
          endpoint: "https://push.example/1",
          keys: { p256dh: "p", auth: "a" },
          locale: "de",
          createdAt: 1,
          notified: {},
        },
      },
    });
    const sent: string[] = [];

    const result = await dispatchMessagePushes({
      store,
      fetchMessages: async () => [message("neu")],
      send: async () => {
        sent.push("abo");
        return "ok";
      },
      now: () => 1000,
    });

    expect(result.sent).toBe(1);
    expect(sent).toEqual(["abo"]);
  });
});
