import { describe, expect, test } from "vitest";
import type { MapPin } from "@/domain/mapPin";
import { toMapStops } from "../toMapStops";

const pin = (id: string, coords: string, name = `Halt ${id}`): MapPin => ({
  id,
  name,
  place: "Bozen",
  coords,
  distance: 100,
  mot: "5",
});

describe("toMapStops", () => {
  test("übernimmt Haltestellen mit gültigen Koordinaten", () => {
    const stops = toMapStops([pin("1", "11.35,46.49")]);

    expect(stops).toHaveLength(1);
    expect(stops[0]).toMatchObject({ id: "1", name: "Halt 1", lat: 46.49, lon: 11.35 });
  });

  test("verwirft Pins ohne oder mit kaputten Koordinaten", () => {
    const stops = toMapStops([pin("1", ""), pin("2", "abc"), pin("3", "11.35,46.49")]);

    expect(stops.map((stop) => stop.id)).toEqual(["3"]);
  });

  test("dedupliziert nach ID, der erste Treffer gewinnt", () => {
    const stops = toMapStops([pin("1", "11.35,46.49", "Bahnhof"), pin("1", "11.40,46.50", "Bahnhof neu")]);

    expect(stops).toHaveLength(1);
    expect(stops[0].name).toBe("Bahnhof");
  });
});
