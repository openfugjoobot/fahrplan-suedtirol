import { describe, expect, it } from "vitest";
import { pickVehicleId } from "../pickVehicle";

/**
 * Klick auf ein Fahrzeug: die Karte liefert die gerenderten Features (ggf.
 * mehrere, weil Halo, Symbol und Label übereinander liegen).
 */
describe("pickVehicleId", () => {
  it("nimmt die Fahrt-Kennung", () => {
    expect(pickVehicleId([{ id: "111126_RAI_313_x:27" }])).toBe("111126_RAI_313_x:27");
  });

  it("faellt auf die Feature-Property zurueck", () => {
    expect(pickVehicleId([{ properties: { id: "abc" } }])).toBe("abc");
  });

  it("ignoriert Features ohne Kennung", () => {
    expect(pickVehicleId([{ properties: { line: "313" } }, { id: "" }])).toBeNull();
    expect(pickVehicleId([])).toBeNull();
  });
});
