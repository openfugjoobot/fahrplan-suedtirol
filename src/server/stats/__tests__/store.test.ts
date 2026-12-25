import { beforeEach, describe, expect, it } from "vitest";
import { dayInRome } from "../time";
import {
  MemoryStatsStore,
  RedisStatsStore,
  dayKey,
  namesKey,
  saltKey,
  visitorsKey,
  type StatsRedis,
} from "../store";

/*
  Der Fake ahmt die Verträge nach, die der Store nutzt: ein Lua-Merge auf dem
  Tagesdokument (ein Aufruf), Hashes für Namen, NX für das Salz und ein
  Set-basierter HyperLogLog. Er prüft damit die Aufrufe, nicht die
  Redis-Implementierung selbst.
*/
class FakeStatsRedis implements StatsRedis {
  values = new Map<string, string>();
  hashes = new Map<string, Map<string, string>>();
  hll = new Map<string, Set<string>>();
  expires: Array<{ key: string; seconds: number }> = [];
  setCalls: Array<{ key: string; options?: { nx?: boolean } }> = [];

  async get<T = unknown>(key: string): Promise<T | null> {
    const raw = this.values.get(key);
    if (raw === undefined) return null;
    // Upstash liefert JSON automatisch deserialisiert, rohe Strings unverändert.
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
    this.setCalls.push({ key, options });
    if (options?.nx && this.values.has(key)) return null;
    this.values.set(key, value);
    return "OK";
  }

  async eval(script: string, keys: string[], args: string[]): Promise<unknown> {
    const key = keys[0]!;
    const raw = this.values.get(key);
    const doc = raw ? (JSON.parse(raw) as { v: number; c: Record<string, number>; s: Record<string, number> }) : { v: 1, c: {}, s: {} };
    /*
      Die Feldnamen aus dem Skript lesen, nicht raten: schreibt das Lua
      `pairs(delta.counters)`, muss die Nutzlast `counters` heißen. Genau diese
      Kopplung war schon einmal falsch (Vercel-Log 25.12.).
    */
    const fields = [...script.matchAll(/pairs\(delta\.(\w+)\)/g)].map(
      (match) => match[1] ?? "",
    );
    const delta = JSON.parse(args[1] ?? "{}") as Record<string, unknown>;
    const counters = (delta[fields[0] ?? "counters"] ?? {}) as Record<string, number>;
    const slots = (delta[fields[1] ?? "slots"] ?? {}) as Record<string, number>;
    for (const [field, count] of Object.entries(counters)) {
      doc.c[field] = (doc.c[field] ?? 0) + count;
    }
    for (const [field, count] of Object.entries(slots)) {
      doc.s[field] = (doc.s[field] ?? 0) + count;
    }
    doc.v = 1;
    this.values.set(key, JSON.stringify(doc));
    this.expires.push({ key, seconds: Number(args[0]) });
    return 1;
  }

  async hset(key: string, values: Record<string, string>): Promise<unknown> {
    const hash = this.hashes.get(key) ?? new Map<string, string>();
    for (const [field, value] of Object.entries(values)) hash.set(field, value);
    this.hashes.set(key, hash);
    return Object.keys(values).length;
  }

  async hgetall(key: string): Promise<Record<string, unknown> | null> {
    const hash = this.hashes.get(key);
    return hash ? Object.fromEntries(hash) : null;
  }

  async pfadd(key: string, ...elements: string[]): Promise<number> {
    const set = this.hll.get(key) ?? new Set<string>();
    const before = set.size;
    for (const element of elements) set.add(element);
    this.hll.set(key, set);
    return set.size === before ? 0 : 1;
  }

  async pfcount(...keys: string[]): Promise<number> {
    return this.hll.get(keys[0] ?? "")?.size ?? 0;
  }

  async expire(key: string, seconds: number): Promise<number> {
    this.expires.push({ key, seconds });
    return 1;
  }
}

describe("Stats-Store (Redis)", () => {
  it("addiert Tageszähler atomar und setzt die Aufbewahrung", async () => {
    const redis = new FakeStatsRedis();
    const store = new RedisStatsStore(redis);
    await store.mergeDay("2026-12-25", {
      counters: { "api|stops": 2 },
      slots: {},
    });
    await store.mergeDay("2026-12-25", {
      counters: { "api|stops": 1, "api|departures": 1 },
      slots: { "Fr-07": 3 },
    });

    const doc = await store.readDay("2026-12-25");
    expect(doc.c["api|stops"]).toBe(3);
    expect(doc.c["api|departures"]).toBe(1);
    expect(doc.s["Fr-07"]).toBe(3);
    expect(redis.expires[0]).toEqual({ key: dayKey("2026-12-25"), seconds: 90 * 86400 });
  });

  it("liest mehrere Tage in Reihenfolge", async () => {
    const redis = new FakeStatsRedis();
    const store = new RedisStatsStore(redis);
    await store.mergeDay("2026-12-25", { counters: { "api|a": 1 }, slots: {} });
    const docs = await store.readDays(["2026-12-24", "2026-12-25"]);
    expect(docs[0]?.c).toEqual({});
    expect(docs[1]?.c["api|a"]).toBe(1);
  });

  it("schreibt Haltestellennamen und setzt auch dort die Frist", async () => {
    const redis = new FakeStatsRedis();
    const store = new RedisStatsStore(redis);
    await store.setLabels({ "stop|66002958": "Bozen, Busbahnhof" });
    expect(await store.readLabels()).toEqual({
      "stop|66002958": "Bozen, Busbahnhof",
    });
    expect(redis.expires).toContainEqual({ key: namesKey(), seconds: 90 * 86400 });
  });

  it("legt das Tagessalz genau einmal an", async () => {
    const redis = new FakeStatsRedis();
    const store = new RedisStatsStore(redis);
    const first = await store.readSalt("2026-12-25");
    const second = await store.readSalt("2026-12-25");
    expect(first).toHaveLength(32);
    expect(second).toBe(first);
    expect(redis.setCalls.filter((call) => call.key === saltKey("2026-12-25"))).toHaveLength(1);
    expect(redis.setCalls[0]?.options).toEqual({ nx: true, px: 48 * 3600 * 1000 });
  });

  it("zählt Besucher über den HyperLogLog", async () => {
    const redis = new FakeStatsRedis();
    const store = new RedisStatsStore(redis);
    await store.addVisitors("2026-12-25", ["a".repeat(32), "b".repeat(32)]);
    await store.addVisitors("2026-12-25", ["a".repeat(32)]);
    expect(await store.visitors(["2026-12-25"])).toEqual([2]);
    expect(redis.expires).toContainEqual({
      key: visitorsKey("2026-12-25"),
      seconds: 90 * 86400,
    });
  });
});

describe("Stats-Store (Speicher)", () => {
  let store: MemoryStatsStore;

  beforeEach(() => {
    store = new MemoryStatsStore();
  });

  it("verhält sich wie der Redis-Store", async () => {
    await store.mergeDay("2026-12-25", { counters: { "api|stops": 1 }, slots: { "Fr-07": 1 } });
    await store.mergeDay("2026-12-25", { counters: { "api|stops": 2 }, slots: {} });
    await store.setLabels({ "stop|1": "Bozen" });
    await store.addVisitors("2026-12-25", ["a".repeat(32), "a".repeat(32)]);
    const doc = await store.readDay("2026-12-25");
    expect(doc.c["api|stops"]).toBe(3);
    expect(doc.s["Fr-07"]).toBe(1);
    expect(await store.readLabels()).toEqual({ "stop|1": "Bozen" });
    expect(await store.visitors(["2026-12-25"])).toEqual([1]);
    expect(store.backend).toBe("memory");
  });

  it("ignoriert kaputte Werte beim Lesen", async () => {
    const doc = await store.readDay(dayInRome());
    expect(doc).toEqual({ v: 1, c: {}, s: {} });
  });
});
