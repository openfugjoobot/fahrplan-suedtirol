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
  it("zeigt den Ortsnamen deutsch (kein \"Bolzano\")", () => {
    const places = mapPins(coord).map((p) => p.place);
    expect(places).not.toContain("Bolzano");
    expect(places).toContain("Bozen");
  });
  it("leitet den Ort auch ohne Namenspräfix aus der Gemeinde ab", () => {
    // "Seilbahn Kohlern" (66002237) trägt in EFA locality "Bolzano", aber kein
    // Ortspräfix im Namen — der deutsche Ort kommt vom Nachbar-Halt (omc).
    const pin = mapPins(coord).find((p) => p.id === "66002237");
    expect(pin?.place).toBe("Bozen");
  });
});
