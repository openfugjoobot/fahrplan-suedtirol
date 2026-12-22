import { describe, expect, it } from "vitest";
import { metersBetween, parseCoords } from "../geo";

/**
 * `domain/geo.ts` ist die eine Stelle, die aus EFAs `"lon,lat"` Zahlen macht.
 * Vorher stand dieselbe Funktion zweimal im Code (`lib/coords.ts` und
 * `domain/companion.ts`), mit einer toten vierten Entfernungsrechnung daneben.
 */
describe("parseCoords", () => {
  it("liest Laenge zuerst — wie EFA liefert", () => {
    // Vertauscht gelesen laege der Punkt in der Nordsee: 46.07 waere die Laenge.
    expect(parseCoords("11.35,46.07")).toEqual({ lat: 46.07, lon: 11.35 });
  });

  it("verwirft Unbrauchbares statt zu raten", () => {
    expect(parseCoords(null)).toBeNull();
    expect(parseCoords(undefined)).toBeNull();
    expect(parseCoords("")).toBeNull();
    expect(parseCoords("keine-zahl,46")).toBeNull();
    expect(parseCoords("11.35")).toBeNull();
  });

  it("verwirft projektierte Koordinaten aus alten Antworten", () => {
    // Kein WGS84: 200000/5000000 waeren metrische Werte.
    expect(parseCoords("5000000,200000")).toBeNull();
    expect(parseCoords("11.35,120")).toBeNull();
  });
});

describe("metersBetween", () => {
  it("misst den Nullabstand als null", () => {
    expect(metersBetween({ lat: 46.07, lon: 11.35 }, { lat: 46.07, lon: 11.35 })).toBe(0);
  });

  it("trifft einen Breitengrad auf rund 111 km", () => {
    const meters = metersBetween({ lat: 46, lon: 11 }, { lat: 47, lon: 11 });
    expect(meters).toBeGreaterThan(110_000);
    expect(meters).toBeLessThan(112_000);
  });

  it("ist in beide Richtungen gleich weit", () => {
    const a = { lat: 46.07, lon: 11.35 };
    const b = { lat: 46.5, lon: 11.1 };
    expect(metersBetween(a, b)).toBeCloseTo(metersBetween(b, a), 6);
  });

  it("beruecksichtigt die Laengenverkuerzung auf 46 Grad Nord", () => {
    // Ein Laengengrad ist auf 46 Grad nur rund 77 km breit, nicht 111.
    const meters = metersBetween({ lat: 46, lon: 11 }, { lat: 46, lon: 12 });
    expect(meters).toBeGreaterThan(76_000);
    expect(meters).toBeLessThan(78_000);
  });
});
