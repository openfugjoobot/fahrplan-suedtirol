import { describe, expect, test } from "vitest";
import { boundsAround, padBounds, radiusForBounds, type Bounds } from "../useMapStops";

const bozen: Bounds = { minLat: 46.46, minLon: 11.30, maxLat: 46.53, maxLon: 11.42 };

describe("radiusForBounds", () => {
  test("deckt die Bildschirmdiagonale ab, nicht nur die halbe Höhe", () => {
    const radius = radiusForBounds(bozen);
    // Diagonale halbieren und mit Sicherheitszuschlag versehen.
    const latM = (bozen.maxLat - bozen.minLat) * 111_320;
    const lonM =
      (bozen.maxLon - bozen.minLon) * 111_320 * Math.cos((((bozen.minLat + bozen.maxLat) / 2) * Math.PI) / 180);
    const diagonalHalf = Math.hypot(latM, lonM) / 2;
    expect(radius).toBeGreaterThanOrEqual(diagonalHalf);
    expect(radius).toBeLessThanOrEqual(diagonalHalf * 1.35);
  });

  test("kleine Ausschnitte bekommen einen Mindestradius", () => {
    const tiny: Bounds = { minLat: 46.498, minLon: 11.354, maxLat: 46.499, maxLon: 11.356 };
    expect(radiusForBounds(tiny)).toBe(1500);
  });

  test("riesige Ausschnitte werden gedeckelt, damit EFA antwortet", () => {
    const huge: Bounds = { minLat: 45, minLon: 10, maxLat: 47.5, maxLon: 13 };
    expect(radiusForBounds(huge)).toBe(25_000);
  });
});

describe("padBounds", () => {
  test("vergrößert um den Faktor symmetrisch um den Mittelpunkt", () => {
    const padded = padBounds(bozen, 1.5);
    const latSpan = bozen.maxLat - bozen.minLat;
    expect(padded.maxLat - padded.minLat).toBeCloseTo(latSpan * 1.5, 6);
    expect((padded.minLat + padded.maxLat) / 2).toBeCloseTo((bozen.minLat + bozen.maxLat) / 2, 6);
  });

  test("bleibt in gültigen Koordinaten", () => {
    const padded = padBounds({ minLat: -89, minLon: -179, maxLat: 89, maxLon: 179 }, 2);
    expect(padded.minLat).toBeGreaterThanOrEqual(-90);
    expect(padded.maxLon).toBeLessThanOrEqual(180);
  });
});

describe("boundsAround", () => {
  test("quadratisch um den Mittelpunkt, damit ein Pan in jede Richtung trifft", () => {
    const b = boundsAround(46.5, 11.35, 5000);
    const latSpanM = (b.maxLat - b.minLat) * 111_320;
    const lonSpanM = (b.maxLon - b.minLon) * 111_320 * Math.cos((46.5 * Math.PI) / 180);
    expect(latSpanM).toBeCloseTo(10_000, -2);
    expect(lonSpanM).toBeCloseTo(10_000, -2);
  });
});
