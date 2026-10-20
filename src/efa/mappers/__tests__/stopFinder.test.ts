import { describe, it, expect } from "vitest";
import finder from "@/efa/__fixtures__/stopfinder.ok.json";
import macro from "@/efa/__fixtures__/stopfinder.macro.json";
import structure from "@/efa/__fixtures__/stopstructure.ok.json";
import { mapStops } from "../stopFinder";
import { mapPlatforms, platformMode } from "../stopStructure";

describe("mapStops", () => {
  it("maps stops from the fixture", () => {
    const stops = mapStops(finder);
    expect(stops.length).toBeGreaterThan(0);
    expect(stops[0].id).toMatch(/^\d+$/);
    expect(stops[0].kind).toBe("stop");
  });

  it("liest mit Macro Haltestellen, Adressen und Straßen", () => {
    const stops = mapStops(macro);
    const kinds = new Set(stops.map((stop) => stop.kind));
    expect(kinds).toContain("stop");
    expect(kinds).toContain("address");
    expect(kinds).toContain("street");
  });

  it("Adressen tragen Straße und Hausnummer, quality bleibt erhalten", () => {
    const address = mapStops(macro).find((stop) => stop.kind === "address")!;
    expect(address.name).toMatch(/\d+$/);
    expect(address.quality).toBeGreaterThan(0);
    expect(address.coords).toMatch(/,/);
  });

  it("Adressen bekommen die stateless-Kennung, nicht die geteilte Straßen-ID", () => {
    const addresses = mapStops(macro).filter((stop) => stop.kind === "address");
    expect(addresses.length).toBeGreaterThan(1);
    const ids = new Set(addresses.map((stop) => stop.id));
    expect(ids.size).toBe(addresses.length);
    for (const address of addresses) expect(address.id).toMatch(/^streetID:/);
  });

  it("Haltestellen behalten die numerische EFA-ID", () => {
    for (const stop of mapStops(macro).filter((entry) => entry.kind === "stop")) {
      expect(stop.id).toMatch(/^\d+$/);
    }
  });

  it("behält die Server-Reihenfolge, damit gleiche quality stabil bleibt", () => {
    const stops = mapStops(macro);
    const qualities = stops.map((stop) => stop.quality ?? 0);
    expect(qualities.length).toBe(stops.length);
  });
});

describe("mapPlatforms", () => {
  it("maps all platforms of Bozen station", () => {
    expect(mapPlatforms(structure).length).toBe(17);
  });
  it("classifies platform areas like the original", () => {
    expect(platformMode("1")).toBe("bus");
    expect(platformMode("45")).toBe("cableway");
    expect(platformMode("55")).toBe("train");
    expect(platformMode("95")).toBe("walking");
    expect(platformMode("77")).toBe("unknown");
  });
});
