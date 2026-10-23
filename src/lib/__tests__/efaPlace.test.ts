import { describe, it, expect } from "vitest";
import { placePrefix } from "../efaPlace";

describe("placePrefix", () => {
  it("nimmt den Teil vor dem ersten Komma", () => {
    expect(placePrefix("Bozen, Rittner Seilbahn")).toBe("Bozen");
    expect(placePrefix("Bolzano, Piazza della Stazione - Bahnhofsplatz")).toBe("Bolzano");
  });
  it("ohne Komma kein Präfix", () => {
    expect(placePrefix("Bahnhof Bozen")).toBeNull();
    expect(placePrefix("")).toBeNull();
    expect(placePrefix(undefined)).toBeNull();
  });
});
