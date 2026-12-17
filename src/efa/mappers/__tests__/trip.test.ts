import { describe, it, expect } from "vitest";
import tripOk from "@/efa/__fixtures__/trip.ok.json";
import tripNext from "@/efa/__fixtures__/trip.next.json";
import { mapConnections } from "../trip";

describe("mapConnections", () => {
  const connections = mapConnections(tripOk);

  it("maps every trip of the fixture", () => {
    expect(connections.length).toBe(4);
  });

  it("derives departure, arrival and duration", () => {
    const first = connections[0];
    expect(first.depart).toMatch(/^\d{2}:\d{2}$/);
    expect(first.arrive).toMatch(/^\d{2}:\d{2}$/);
    expect(first.duration).toMatch(/^\d{2}:\d{2}$/);
  });

  it("exposes intermediate stops without the endpoints", () => {
    const leg = connections[0].legs[0];
    expect(leg.intermediateStops.map((s) => s.name)).not.toContain(leg.departure?.name);
    expect(leg.intermediateStops.map((s) => s.name)).not.toContain(leg.arrival?.name);
  });

  it("counts only the changes between rides (walk legs do not count)", () => {
    for (const c of connections) {
      const rides = c.legs.filter((leg) => leg.modeType !== "99" && leg.modeType !== "100");
      expect(c.interchange).toBe(Math.max(0, rides.length - 1));
    }
  });

  it("never claims punctuality without realtime data", () => {
    for (const c of connections) {
      for (const leg of c.legs) {
        for (const point of [leg.departure, leg.arrival]) {
          if (!point) continue;
          if (!point.realtime) expect(point.punctuality).toEqual({ kind: "unknown" });
        }
      }
    }
  });

  it("maps the paging fixture too", () => {
    expect(mapConnections(tripNext).length).toBeGreaterThan(0);
  });
});
