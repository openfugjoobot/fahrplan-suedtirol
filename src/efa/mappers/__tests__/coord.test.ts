import { describe, it, expect } from "vitest";
import coord from "@/efa/__fixtures__/coord.ok.json";
import { mapPins } from "../coord";

describe("mapPins", () => {
  it("maps all pins of the fixture", () => {
    expect(mapPins(coord).length).toBe(112);
  });
  it("every pin has coords and a name", () => {
    for (const pin of mapPins(coord)) {
      expect(pin.coords).toContain(",");
      expect(pin.name.length).toBeGreaterThan(0);
    }
  });
  it("extracts the mode list", () => {
    const withModes = mapPins(coord).filter((p) => p.mot.length > 0);
    expect(withModes.length).toBeGreaterThan(50);
  });
});
