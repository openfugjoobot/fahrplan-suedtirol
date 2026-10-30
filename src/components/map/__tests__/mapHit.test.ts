import { describe, expect, test } from "vitest";
import { hitStops, type MapHit } from "../mapHit";

/**
 * `hitStops` ist die eine Frage, die ein Aufrufer stellt: „lag an diesem Punkt
 * ein Halt?". Sie steht hier, weil Klicks auf der Karte sonst nur ueber das
 * gerenderte Bild zu pruefen waeren — und das ist nicht reproduzierbar.
 */
describe("hitStops", () => {
  const leer: MapHit = { point: { x: 10, y: 20 }, stops: [], clusterId: null, stop: null };

  test("leerer Treffer ist kein Halt", () => {
    expect(hitStops(leer)).toBe(false);
    expect(hitStops(null)).toBe(false);
    expect(hitStops(undefined)).toBe(false);
  });

  test("Halt im Treffer-Rechteck zaehlt", () => {
    expect(
      hitStops({ ...leer, stops: ["66002084"], stop: { id: "66002084", name: "Waltherplatz", lat: 46.5, lon: 11.35 } }),
    ).toBe(true);
  });

  test("Cluster ist kein Halt (er oeffnet kein Popover)", () => {
    expect(hitStops({ ...leer, clusterId: 3 })).toBe(false);
  });
});
