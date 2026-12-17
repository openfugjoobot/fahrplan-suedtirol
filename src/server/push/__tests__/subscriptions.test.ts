import { describe, expect, it } from "vitest";
import {
  emptyPushStore,
  pushSubscriptionKey,
  type PushStore,
  type PushStoreData,
} from "../store";
import {
  removePushSubscription,
  savePushSubscription,
} from "../subscriptions";

class MemoryStore implements PushStore {
  data: PushStoreData;
  constructor(data: PushStoreData = emptyPushStore()) {
    this.data = structuredClone(data);
  }
  async read() {
    return structuredClone(this.data);
  }
  async write(data: PushStoreData) {
    this.data = structuredClone(data);
  }
}

const input = {
  endpoint: "https://push.example/a",
  keys: { p256dh: "p256dh", auth: "auth" },
  locale: "de" as const,
};

describe("Push-Abos", () => {
  it("legt ein Abo an und markiert bekannte Meldungen als gesehen", async () => {
    const store = new MemoryStore({ ...emptyPushStore(), seeded: true, known: { alt: 1 } });
    await savePushSubscription(input, { store, now: () => 100 });

    const saved = store.data.subscriptions[pushSubscriptionKey(input.endpoint)];
    expect(saved).toMatchObject({
      endpoint: input.endpoint,
      keys: input.keys,
      locale: "de",
      createdAt: 100,
      notified: { alt: 100 },
    });
  });

  it("aktualisiert ein bestehendes Abo ohne die bisherigen IDs zu verlieren", async () => {
    const store = new MemoryStore({
      seeded: true,
      known: { alt: 1 },
      subscriptions: {
        [pushSubscriptionKey(input.endpoint)]: {
          ...input,
          createdAt: 1,
          notified: { alt: 1, schon: 2 },
        },
      },
    });
    await savePushSubscription({ ...input, locale: "it" }, { store, now: () => 200 });
    const saved = store.data.subscriptions[pushSubscriptionKey(input.endpoint)];
    expect(saved.locale).toBe("it");
    expect(saved.createdAt).toBe(1);
    expect(saved.notified).toEqual({ alt: 1, schon: 2 });
  });

  it("entfernt ein Abo und ist bei unbekanntem Endpunkt still", async () => {
    const store = new MemoryStore({
      ...emptyPushStore(),
      subscriptions: {
        [pushSubscriptionKey(input.endpoint)]: { ...input, createdAt: 1, notified: {} },
      },
    });
    await removePushSubscription(input.endpoint, { store });
    expect(store.data.subscriptions).toEqual({});
    await expect(
      removePushSubscription("https://push.example/unbekannt", { store }),
    ).resolves.toBeUndefined();
  });
});
