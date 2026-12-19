import { describe, expect, test } from "vitest";
import { TRIP_WINDOW_AFTER, TRIP_WINDOW_BEFORE, tripRunWindowPoints } from "../tripWindow";
import type { TripRun } from "@/domain/departure";

function makeRun(stopCount = 12): TripRun {
  const stops = Array.from({ length: stopCount }, (_, i) => ({
    id: `s${i}`,
    name: `Halt ${i}`,
    time: null,
    delayMin: null,
    coords: `${(11.3 + i * 0.01).toFixed(4)},46.5000`,
  }));
  // Fahrspur mit einem Zwischenpunkt je Abschnitt.
  const path: string[] = [];
  for (let i = 0; i < stopCount; i += 1) {
    path.push((11.3 + i * 0.01).toFixed(4) + ",46.5000");
    if (i < stopCount - 1) path.push((11.3 + (i + 0.5) * 0.01).toFixed(4) + ",46.5000");
  }
  return { destination: "Ende", lineName: "3", stops, path: path.join(" ") };
}

function extent(points: Array<[number, number]>) {
  const lons = points.map((p) => p[0]);
  return { west: Math.min(...lons), east: Math.max(...lons) };
}

describe("tripRunWindowPoints", () => {
  test("Fenster um die eigene Haltestelle: 2 davor, 5 danach", () => {
    const run = makeRun();
    const points = tripRunWindowPoints(run, "s5");
    const lonFor = (i: number) => Number((11.3 + i * 0.01).toFixed(4));
    const from = 5 - TRIP_WINDOW_BEFORE;
    const to = 5 + TRIP_WINDOW_AFTER;

    const { west, east } = extent(points);
    expect(west).toBeCloseTo(lonFor(from), 4);
    expect(east).toBeCloseTo(lonFor(to), 4);
    // Die ganze Linie bis s11 wird NICHT mehr gezeigt.
    expect(east).toBeLessThan(lonFor(11));
  });

  test("am Anfang: nicht vor den ersten Halt greifen", () => {
    const points = tripRunWindowPoints(makeRun(), "s0");
    const { west, east } = extent(points);
    expect(west).toBeCloseTo(11.3, 4);
    expect(east).toBeCloseTo(11.35, 4);
  });

  test("am Ende: bis zum letzten Halt", () => {
    const points = tripRunWindowPoints(makeRun(), "s11");
    const { west, east } = extent(points);
    expect(west).toBeCloseTo(11.39, 4);
    expect(east).toBeCloseTo(11.41, 4);
  });

  test("unbekannter Halt: lieber die ganze Fahrt als der falsche Abschnitt", () => {
    const points = tripRunWindowPoints(makeRun(), "unbekannt");
    const { west, east } = extent(points);
    expect(west).toBeCloseTo(11.3, 4);
    expect(east).toBeCloseTo(11.41, 4);
  });

  test("ohne Halte faellt es auf die Fahrspur zurueck", () => {
    const run: TripRun = {
      destination: null,
      lineName: null,
      stops: [],
      path: "11.30,46.50 11.31,46.51 11.32,46.52",
    };
    expect(tripRunWindowPoints(run, "s0")).toHaveLength(3);
  });

  test("ohne Fahrt nichts", () => {
    expect(tripRunWindowPoints(null, "s0")).toEqual([]);
  });
});
