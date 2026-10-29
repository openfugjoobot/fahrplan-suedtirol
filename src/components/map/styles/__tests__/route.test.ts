import { describe, expect, it } from "vitest";

import { endpointsOf, legsToFeatures, parsePathToGeoJson } from "../preview/route";

/**
 * Regressionstests fuer die Fahrt-Linie der Stil-Vorschau.
 *
 * Der Bug war still: die Vorschau meldete „Route mit 0 Etappen“, weil `legs`
 * in der echten EFA-Antwort ein OBJEKT mit numerischen Schluesseln ist
 * (`{ "0": {...}, "1": {...} }`) — der Code las nur Arrays.
 */

const path = "11.35,46.49 11.36,46.50 11.37,46.51";

function leg(extra: Record<string, unknown> = {}) {
  return {
    path,
    mode: { type: "5", code: "5", number: "110" },
    departure: { name: "Bozen Waltherplatz" },
    arrival: { name: "Meran Bahnhof" },
    ...extra,
  };
}

describe("parsePathToGeoJson", () => {
  it("macht aus ``lon,lat``-Paaren GeoJSON-Koordinaten", () => {
    expect(parsePathToGeoJson(path)).toEqual([
      [11.35, 46.49],
      [11.36, 46.5],
      [11.37, 46.51],
    ]);
  });

  it("verwirft Unsinn statt NaN in die Geometrie zu schreiben", () => {
    expect(parsePathToGeoJson("11.3,46.4 kaputt 11.4,46.5")).toEqual([
      [11.3, 46.4],
      [11.4, 46.5],
    ]);
    expect(parsePathToGeoJson(null)).toEqual([]);
  });
});

describe("legsToFeatures", () => {
  it("liest `legs` als Objekt mit numerischen Schluesseln (echte EFA-Form)", () => {
    const trip = { legs: { "0": leg(), "1": leg({ mode: { type: "5", code: "6" } }) } };
    expect(legsToFeatures(trip)).toHaveLength(2);
  });

  it("liest `legs` als Liste von Huellen und als nackte Liste", () => {
    expect(legsToFeatures({ legs: [{ leg: leg() }] })).toHaveLength(1);
    expect(legsToFeatures({ legs: [leg(), leg()] })).toHaveLength(2);
  });

  it("setzt Gattung aus mode.code — Ersatzbuscode 17 vor mode.type", () => {
    const [bus] = legsToFeatures({ legs: [leg()] });
    expect(bus.properties.kind).toBe("bus");
    const [ersatz] = legsToFeatures({ legs: [leg({ mode: { type: "5", code: "17" } })] });
    expect(ersatz.properties.kind).toBe("replacement");
  });

  it("laesst Etappen ohne Geometrie weg, statt leere Linien zu bauen", () => {
    expect(legsToFeatures({ legs: [leg({ path: "" }), leg()] })).toHaveLength(1);
  });
});

describe("endpointsOf", () => {
  it("nimmt Start der ersten und Ende der letzten Etappe", () => {
    const features = legsToFeatures({ legs: [leg(), leg({ path: "11.4,46.6 11.5,46.7" })] });
    const [start, end] = endpointsOf(features);
    expect(start.geometry.coordinates).toEqual([11.35, 46.49]);
    expect(end.geometry.coordinates).toEqual([11.5, 46.7]);
  });

  it("liefert nichts ohne Etappen", () => {
    expect(endpointsOf([])).toEqual([]);
  });
});
