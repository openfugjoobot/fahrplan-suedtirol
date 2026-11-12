import { describe, expect, it } from "vitest";
import type { Vehicle } from "@/domain/vehicle";
import { resolveOpenVehicle } from "../openVehicle";

/** Tick-Folge simulieren: was zeigt das Popup, wann geht es zu? */
const vehicle = (id: string): Vehicle => ({
  id,
  line: "1",
  direction: "x",
  operator: "SASA",
  vehicleRef: "1",
  lat: 46.5,
  lon: 11.3,
  delaySec: 0,
  nextStopRef: "it:22021:1:0:1",
  atStop: false,
  recordedAt: "2026-11-12T05:00:00Z",
  train: false,
});

function ticks(openId: string | null, feed: Vehicle[][]) {
  let last: Vehicle | null = null;
  let missing = 0;
  const frames: Array<{ vehicle: string | null; forget: boolean }> = [];
  for (const list of feed) {
    const result = resolveOpenVehicle(openId, list, last, missing);
    if (result.vehicle) last = result.vehicle;
    frames.push({ vehicle: result.vehicle?.id ?? null, forget: result.forget });
    if (result.forget) {
      openId = null;
      last = null;
      missing = 0;
      continue;
    }
    missing = list.some((v) => v.id === openId) ? 0 : missing + 1;
  }
  return frames;
}

describe("resolveOpenVehicle ueber mehrere Ticks", () => {
  it("haelt das Popup ueber einen Aussetzer hinweg offen", () => {
    const frames = ticks("a", [[vehicle("a")], [], [vehicle("a")]]);
    expect(frames.map((f) => f.vehicle)).toEqual(["a", "a", "a"]);
    expect(frames.some((f) => f.forget)).toBe(false);
  });

  it("schliesst nach drei Ticks ohne die Fahrt", () => {
    const frames = ticks("a", [[], [], [], []]);
    expect(frames.map((f) => f.forget)).toEqual([false, false, true, false]);
  });

  it("zeigt beim Wechsel sofort das neue Fahrzeug", () => {
    const frames = ticks("b", [[vehicle("a"), vehicle("b")]]);
    expect(frames[0].vehicle).toBe("b");
  });
});
