import { describe, it, expect } from "vitest";
import { placePrefix, shortStopName } from "../efaPlace";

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

describe("shortStopName", () => {
  it("zeigt nur den Haltestellenteil hinter dem Ort", () => {
    expect(shortStopName("Montan, Dolomitenstraße")).toBe("Dolomitenstraße");
    expect(shortStopName("Bozen, Bahnhof")).toBe("Bahnhof");
  });
  it("laesst Namen ohne Ortspräfix stehen", () => {
    expect(shortStopName("Bahnhof Bozen")).toBe("Bahnhof Bozen");
    expect(shortStopName("Tramin an der Weinstraße, Bahnhof Neumarkt - Tramin")).toBe(
      "Bahnhof Neumarkt - Tramin",
    );
    expect(shortStopName("")).toBe("");
    expect(shortStopName(undefined)).toBe("");
  });
});
