import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/efa/endpoints/stopFinder", () => ({ fetchStops: vi.fn(async () => [{ id: "1", name: "Bozen" }]) }));
vi.mock("@/efa/endpoints/dmRequest", () => ({ fetchDepartures: vi.fn(async () => ({ stop: "Bozen", departures: [] })) }));
vi.mock("@/efa/endpoints/addInfo", () => ({ fetchMessages: vi.fn(async () => []) }));
vi.mock("@/server/cache", () => {
  const store = new Map<string, unknown>();
  return {
    TTL: { stops: 1, connections: 1, departures: 1, messages: 1, pins: 1, platforms: 1 },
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

import { findStops } from "../usecases/stops";
import { getDepartures } from "../usecases/departures";
import { getMessages } from "../usecases/messages";
import { fetchStops } from "@/efa/endpoints/stopFinder";

describe("usecases", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ignores queries shorter than three characters", async () => {
    expect(await findStops("Bo")).toEqual([]);
    expect(fetchStops).not.toHaveBeenCalled();
  });

  it("caches identical lookups", async () => {
    await findStops("Bozen");
    await findStops("bozen");
    expect(fetchStops).toHaveBeenCalledTimes(1);
  });

  it("delegates departures and messages", async () => {
    expect((await getDepartures("66000468")).stop).toBe("Bozen");
    expect(await getMessages()).toEqual([]);
  });
});
