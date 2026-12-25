import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStatsStore } from "../store";
import { dayInRome } from "../time";
import {
  flushStats,
  pendingEvents,
  record,
  recordSlot,
  recordVisitor,
  resetStats,
} from "../recorder";

afterEach(() => {
  resetStats();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

beforeEach(() => {
  resetStats();
});

describe("Recorder", () => {
  it("sammelt Zähler und schreibt sie beim Flush", async () => {
    const store = new MemoryStatsStore();
    record("api", "stops");
    record("api", "stops");
    record("api_err", "connections:502");
    record("stop", "66002958", "Bozen, Busbahnhof");
    recordSlot();

    expect(pendingEvents()).toBe(5);
    await flushStats(store);

    const day = dayInRome();
    const doc = await store.readDay(day);
    expect(doc.c["api|stops"]).toBe(2);
    expect(doc.c["api_err|connections:502"]).toBe(1);
    expect(doc.c["stop|66002958"]).toBe(1);
    expect(Object.values(doc.s).reduce((sum, count) => sum + count, 0)).toBe(1);
    expect(await store.readLabels()).toEqual({
      "stop|66002958": "Bozen, Busbahnhof",
    });
    // Nach dem Flush ist der Puffer leer.
    expect(pendingEvents()).toBe(0);
  });

  it("verwirft unsinnige Schlüssel und überlange Namen", async () => {
    const store = new MemoryStatsStore();
    record("api", "mit leerzeichen und / slash");
    record("api", "x".repeat(200));
    record("stop", "123", `${"Name ".repeat(50)}`);
    await flushStats(store);

    const doc = await store.readDay(dayInRome());
    expect(Object.keys(doc.c)).toEqual(["stop|123"]);
    const labels = await store.readLabels();
    expect(labels["stop|123"]?.length).toBeLessThanOrEqual(120);
  });

  it("nimmt nur gültige Besucher-Digests", async () => {
    const store = new MemoryStatsStore();
    recordVisitor("nicht-hex");
    recordVisitor("a".repeat(32));
    await flushStats(store);
    expect(await store.visitors([dayInRome()])).toEqual([1]);
  });

  it("legt Ereignisse am Tageswechsel in den richtigen Tag", async () => {
    vi.useFakeTimers();
    const store = new MemoryStatsStore();
    vi.setSystemTime(new Date("2026-12-25T22:59:00Z"));
    record("api", "stops");
    vi.setSystemTime(new Date("2026-12-25T23:01:00Z"));
    record("api", "departures");
    await flushStats(store);

    expect((await store.readDay("2026-12-25")).c["api|stops"]).toBe(1);
    expect((await store.readDay("2026-12-26")).c["api|departures"]).toBe(1);
  });

  it("schreibt nicht, wenn die Statistik abgeschaltet ist", async () => {
    vi.stubEnv("STATS_ENABLED", "0");
    const store = new MemoryStatsStore();
    record("api", "stops");
    expect(pendingEvents()).toBe(0);
    await flushStats(store);
    expect((await store.readDay(dayInRome())).c).toEqual({});
  });

  it("lässt einen Flush-Fehler nicht im Puffer hängen", async () => {
    const store = new MemoryStatsStore();
    vi.spyOn(store, "mergeDay").mockRejectedValue(new Error("redis weg"));
    record("api", "stops");
    await expect(flushStats(store)).rejects.toThrow("redis weg");
    expect(pendingEvents()).toBe(0);
  });
});
