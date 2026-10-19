import { describe, it, expect } from "vitest";
import finder from "@/efa/__fixtures__/stopfinder.ok.json";
import structure from "@/efa/__fixtures__/stopstructure.ok.json";
import { mapStops } from "../stopFinder";
import { mapPlatforms, platformMode } from "../stopStructure";

describe("mapStops", () => {
  it("maps stops from the fixture", () => {
    const stops = mapStops(finder);
    expect(stops.length).toBeGreaterThan(0);
    expect(stops[0].id).toMatch(/^\d+$/);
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
