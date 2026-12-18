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

describe("stopFeaturesOf", () => {
  it("nimmt Start, Zwischenhalte und Ziel in Fahrtrichtung", async () => {
    const { stopFeaturesOf } = await import("../preview/route");
    const features = stopFeaturesOf({
      legs: [
        {
          path,
          departure: { name: "Bozen", coords: "11.3500,46.4900" },
          arrival: { name: "Meran", coords: "11.1600,46.6700" },
          intermediateStops: [
            { name: "Leifers", coords: "11.3000,46.4200" },
            { name: "Auer", coords: "11.2900,46.3400" },
          ],
        },
      ],
    });
    expect(features.map((f) => f.properties.name)).toEqual([
      "Bozen",
      "Leifers",
      "Auer",
      "Meran",
    ]);
    expect(features[0].properties.role).toBe("start");
    expect(features[features.length - 1].properties.role).toBe("end");
    // Verbindungs-Halte sind markiert: die Karte malt Start/Ziel nur einmal.
    expect(features.every((f) => f.properties.connection)).toBe(true);
  });

  it("entprellt denselben Halt an einem Umstieg und nimmt nur Halte mit Koordinaten", async () => {
    const { stopFeaturesOf } = await import("../preview/route");
    const features = stopFeaturesOf({
      legs: {
        0: {
          departure: { name: "Bozen", coords: "11.3500,46.4900" },
          arrival: { name: "Meran", coords: "11.1600,46.6700" },
          intermediateStops: [{ name: "ohne Koordinaten" }],
        },
        1: {
          departure: { name: "Meran", coords: "11.1600,46.6700" },
          arrival: { name: "Passeier", coords: "11.1900,46.7400" },
        },
      },
    });
    // Meran nur einmal, „ohne Koordinaten“ entfaellt.
    expect(features.map((f) => f.properties.name)).toEqual(["Bozen", "Meran", "Passeier"]);
    expect(features[1].properties.role).toBe("stop");
  });

  it("liefert bei leerer Verbindung keine Punkte", async () => {
    const { stopFeaturesOf } = await import("../preview/route");
    expect(stopFeaturesOf(null)).toEqual([]);
    expect(stopFeaturesOf({ legs: [] })).toEqual([]);
  });
});

describe("stopFeaturesOf mit roher EFA-Antwort", () => {
  it("liest points (Abfahrt/Ankunft) mit ref.coords statt departure/arrival", async () => {
    const { stopFeaturesOf } = await import("../preview/route");
    // Gemessene Form der EFA-Antwort (29.10.): points statt departure/arrival.
    const features = stopFeaturesOf({
      legs: {
        0: {
          path,
          points: [
            {
              name: "Bozen, Waltherplatz",
              usage: "departure",
              ref: { coords: "11.354295,46.497856" },
            },
            {
              name: "Bozen, Bahnhof Bozen",
              usage: "arrival",
              ref: { coords: "11.357931,46.496647" },
            },
          ],
        },
        1: {
          path,
          points: [
            {
              name: "Bozen, Bahnhof Bozen",
              usage: "departure",
              ref: { coords: "11.357931,46.496647" },
            },
            {
              name: "Meran, Bahnhof",
              usage: "arrival",
              ref: { coords: "11.160000,46.670000" },
            },
          ],
        },
      },
    });
    expect(features.map((f) => f.properties.name)).toEqual([
      "Bozen, Waltherplatz",
      "Bozen, Bahnhof Bozen",
      "Meran, Bahnhof",
    ]);
    expect(features[0].properties.role).toBe("start");
    expect(features[features.length - 1].properties.role).toBe("end");
    // Verbindungs-Halte sind markiert: die Karte malt Start/Ziel nur einmal.
    expect(features.every((f) => f.properties.connection)).toBe(true);
  });
});
