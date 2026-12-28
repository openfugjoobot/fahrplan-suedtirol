import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/efa/endpoints/stopFinder", () => ({ fetchStops: vi.fn(async () => [{ id: "1", name: "Bozen" }]) }));
vi.mock(import("@/efa/endpoints/dmRequest"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    // Die echte Grenze bleibt stehen; nur der Netzaufruf ist ersetzt.
    fetchDepartures: vi.fn(async () => ({ stop: "Bozen", departures: [] })),
  };
});
vi.mock("@/efa/endpoints/addInfo", () => ({ fetchMessages: vi.fn(async () => []) }));
vi.mock("@/efa/endpoints/vehicles", () => ({
  fetchVehicles: vi.fn(async () => [
    {
      id: "x1",
      line: "313",
      direction: "Pflersch",
      operator: "RAI",
      vehicleRef: "5318",
      lat: 46.9,
      lon: 11.4,
      delaySec: 30,
      nextStopRef: "it:22021:1391:0:7939",
      atStop: false,
      recordedAt: "2026-11-11T18:10:42Z",
      train: false,
    },
  ]),
}));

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

import { findStops } from "../usecases/stops";
import { getDepartures } from "../usecases/departures";
import { getMessages } from "../usecases/messages";
import { fetchStops } from "@/efa/endpoints/stopFinder";
import { fetchDepartures } from "@/efa/endpoints/dmRequest";
import { getVehicles } from "../usecases/vehicles";
import { fetchVehicles } from "@/efa/endpoints/vehicles";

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

  it("reicht Fahrzeuge durch und cached sie", async () => {
    const first = await getVehicles();
    const second = await getVehicles();
    expect(first.map((v) => v.id)).toEqual(["x1"]);
    expect(second).toBe(first);
    expect(fetchVehicles).toHaveBeenCalledTimes(1);
  });

  it("delegates departures and messages", async () => {
    expect((await getDepartures("66000468")).stop).toBe("Bozen");
    expect(await getMessages()).toEqual([]);
  });

  it("teilt den Koordinaten-Cache und kürzt erst danach", async () => {
    /*
      EFA bekommt für Koordinaten immer die hohe Grenze; der Wunschwert des
      Aufrufers darf deshalb nicht im Schlüssel stehen. Sonst lüde die App
      (60) neben der Landing Page (12) denselben Umkreis noch einmal.
    */
    vi.mocked(fetchDepartures).mockResolvedValueOnce({
      stop: "Vill, Obervill",
      departures: Array.from({ length: 5 }, (_, index) => ({
        stopName: index < 2 ? "Vill, Obervill" : "Vill, Cavalesestraße",
      })) as unknown as Awaited<ReturnType<typeof fetchDepartures>>["departures"],
    });

    const kurz = await getDepartures("", 3, { coord: "11.2817104,46.316671" });
    const lang = await getDepartures("", 5, { coord: "11.2817104,46.316671" });

    expect(kurz.departures).toHaveLength(3);
    expect(lang.departures).toHaveLength(5);
    expect(fetchDepartures).toHaveBeenCalledTimes(1);
  });
});
