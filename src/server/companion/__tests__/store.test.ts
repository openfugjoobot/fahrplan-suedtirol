import { afterEach, describe, expect, it, vi } from "vitest";
import type { RedisLike } from "@/server/storage/redis";
import {
  RedisCompanionStore,
  createCompanionStore,
  emptyCompanionStore,
} from "../store";

class FakeRedis implements RedisLike {
  values = new Map<string, string>();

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

afterEach(() => vi.unstubAllEnvs());

describe("RedisCompanionStore", () => {
  it("liefert ohne Eintrag einen leeren Stand", async () => {
    const store = new RedisCompanionStore(new FakeRedis());
    expect(await store.read()).toEqual(emptyCompanionStore());
  });

  it("schluckt kaputte Werte statt den Lauf abzubrechen", async () => {
    const redis = new FakeRedis();
    redis.values.set("fahrplan:companion:store", "{");
    const store = new RedisCompanionStore(redis);
    expect(await store.read()).toEqual(emptyCompanionStore());
  });

  it("haelt die Lease getrennt vom JSON und gibt sie nur dem Besitzer frei", async () => {
    const redis = new FakeRedis();
    const store = new RedisCompanionStore(redis);
    const now = 1_000;

    expect(await store.acquire("a", now)).toBe(true);
    expect(await store.acquire("b", now)).toBe(false);
    expect(await store.acquire("a", now)).toBe(false);

    await store.release("b");
    expect(await store.acquire("b", now)).toBe(false);

    await store.release("a");
    expect(await store.acquire("b", now)).toBe(true);
  });

  it("schreibt keine Lease in den Fahrtstand", async () => {
    const redis = new FakeRedis();
    const store = new RedisCompanionStore(redis);
    await store.write({
      journeys: {},
      lease: { owner: "a", until: 123 },
    });
    const raw = redis.values.get("fahrplan:companion:store") ?? "";
    expect(raw).not.toContain("lease");
    expect(await store.read()).toEqual(emptyCompanionStore());
  });

  it("waehlt mit Redis-Umgebung den Redis-Store", () => {
    vi.stubEnv("KV_REST_API_URL", "https://example.upstash.io");
    vi.stubEnv("KV_REST_API_TOKEN", "test-token");
    expect(createCompanionStore()).toBeInstanceOf(RedisCompanionStore);
  });
});
