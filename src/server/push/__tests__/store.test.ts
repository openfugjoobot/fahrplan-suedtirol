import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RedisLike } from "@/server/storage/redis";
import {
  FilePushStore,
  RedisPushStore,
  createPushStore,
  emptyPushStore,
  pushSubscriptionKey,
} from "../store";

class FakeRedis implements RedisLike {
  values = new Map<string, string>();
  sets = 0;

  async get<T = unknown>(key: string): Promise<T | null> {
    const raw = this.values.get(key);
    if (raw == null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as T;
    }
  }

  async set(
    key: string,
    value: string,
    options?: { nx?: boolean; px?: number },
  ): Promise<unknown> {
    if (options?.nx && this.values.has(key)) return null;
    this.values.set(key, value);
    this.sets += 1;
    return "OK";
  }

  async eval(
    _script: string,
    keys: string[],
    args: string[],
  ): Promise<unknown> {
    if (this.values.get(keys[0]) === args[0]) {
      this.values.delete(keys[0]);
      return 1;
    }
    return 0;
  }
}

let dir: string | null = null;

afterEach(async () => {
  vi.unstubAllEnvs();
  if (dir) {
    await rm(dir, { recursive: true, force: true });
    dir = null;
  }
});

describe("PushStore", () => {
  it("liefert ohne Datei einen leeren Stand", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-store-"));
    const store = new FilePushStore(join(dir, "store.json"));
    expect(await store.read()).toEqual(emptyPushStore());
  });

  it("schreibt und liest Abos und Meldungsstand", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-store-"));
    const path = join(dir, "store.json");
    const store = new FilePushStore(path);
    const data = {
      seeded: true,
      known: { "m-1": 1000 },
      subscriptions: {
        [pushSubscriptionKey("https://push.example/a")]: {
          endpoint: "https://push.example/a",
          keys: { p256dh: "p", auth: "a" },
          locale: "it" as const,
          createdAt: 1,
          notified: { "m-1": 1000 },
        },
      },
    };

    await store.write(data);
    expect(await store.read()).toEqual(data);
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(data);
  });

  it("faellt bei kaputtem JSON auf leer zurueck", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-store-"));
    const path = join(dir, "store.json");
    const store = new FilePushStore(path);
    await store.write(emptyPushStore());
    await import("node:fs/promises").then((fs) => fs.writeFile(path, "{", "utf8"));
    expect(await store.read()).toEqual(emptyPushStore());
  });

  it("verwirft ungueltige Abo-Eintraege beim Lesen", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-store-"));
    const path = join(dir, "store.json");
    await import("node:fs/promises").then((fs) =>
      fs.writeFile(
        path,
        JSON.stringify({ seeded: true, known: { a: 1 }, subscriptions: { x: { endpoint: 3 } } }),
      ),
    );
    const store = new FilePushStore(path);
    expect(await store.read()).toEqual({ seeded: true, known: { a: 1 }, subscriptions: {} });
  });

  it("schreibt und liest Abos im Redis-Store", async () => {
    const redis = new FakeRedis();
    const store = new RedisPushStore(redis);
    expect(await store.read()).toEqual(emptyPushStore());

    const data = {
      seeded: true,
      known: { "m-1": 1000 },
      subscriptions: {
        [pushSubscriptionKey("https://push.example/a")]: {
          endpoint: "https://push.example/a",
          keys: { p256dh: "p", auth: "a" },
          locale: "de" as const,
          createdAt: 1,
          notified: { "m-1": 1000 },
        },
      },
    };
    await store.write(data);
    expect(await store.read()).toEqual(data);
    expect(redis.sets).toBe(1);
  });

  it("faellt im Redis-Store bei kaputtem JSON auf leer zurueck", async () => {
    const redis = new FakeRedis();
    redis.values.set("fahrplan:push:store", "{");
    const store = new RedisPushStore(redis);
    expect(await store.read()).toEqual(emptyPushStore());

    redis.values.set("fahrplan:push:store", "kein json");
    expect(await store.read()).toEqual(emptyPushStore());
    expect(redis.sets).toBe(0);
  });

  it("waehlt mit Redis-Umgebung den Redis-Store", () => {
    vi.stubEnv("KV_REST_API_URL", "https://example.upstash.io");
    vi.stubEnv("KV_REST_API_TOKEN", "test-token");
    expect(createPushStore()).toBeInstanceOf(RedisPushStore);
  });
});
