import { describe, expect, it, vi, beforeEach } from "vitest";

// Die echte Modul-Sperre (SQLite) wird ersetzt, wie in `usecases.test.ts`.
// Wie in `usecases.test.ts`: ein Map-basierter Cache, damit Cache-Verhalten
// wirklich gemessen wird und nicht die SQLite-Sperre im Test stört.
vi.mock("@/server/cache", () => {
  const store = new Map<string, unknown>();
  return {
    TTL: { stops: 1, connections: 1, departures: 1, messages: 1, pins: 1, platforms: 1, vehicles: 1 },
    cache: {
      wrap: async (key: string, _ttl: number, compute: () => Promise<unknown>) => {
        if (store.has(key)) return store.get(key);
        const value = await compute();
        store.set(key, value);
        return value;
      },
    },
  };
});

vi.mock("@/efa/endpoints/vehicleStop", () => ({
  fetchVehicleStop: vi.fn(async (ref: string) =>
    ref.includes("2164") ? { name: "Eurac", place: "Bozen", gid: "it:22021:2164" } : null,
  ),
}));

import { getVehicleStop } from "@/server/usecases/vehicleStop";
import { fetchVehicleStop } from "@/efa/endpoints/vehicleStop";

/**
 * Halt-Name zum Stop-Ref. Der Ref geht unverändert an EFA — keine Ableitung,
 * kein Trim auf dem Weg (Ivan, 11.11.).
 */
describe("getVehicleStop", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reicht den Ref unveraendert durch", async () => {
    await getVehicleStop("it:apb:ScheduledStopPoint:it:22021:2164:0:2760");
    expect(fetchVehicleStop).toHaveBeenCalledWith(
      "it:apb:ScheduledStopPoint:it:22021:2164:0:2760",
      expect.anything(),
    );
  });

  it("gibt null ohne Treffer", async () => {
    expect(await getVehicleStop("it:22021:9999:0:1")).toBeNull();
  });

  it("gibt null ohne Ref, ohne EFA zu fragen", async () => {
    expect(await getVehicleStop("   ")).toBeNull();
    expect(fetchVehicleStop).not.toHaveBeenCalled();
  });

  it("cached denselben Ref", async () => {
    await getVehicleStop("it:22021:2164:0:2760");
    await getVehicleStop("it:22021:2164:0:2760");
    expect(fetchVehicleStop).toHaveBeenCalledTimes(1);
  });
});
