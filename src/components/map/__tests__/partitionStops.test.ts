import { describe, expect, test } from "vitest";
import { partitionStops } from "../partitionStops";
import type { MapStop } from "../toMapStops";

describe("partitionStops", () => {
  const stops: MapStop[] = [
    { id: "1", name: "A", place: "Bozen", lat: 46.5, lon: 11.35 },
    { id: "2", name: "B", place: "Bozen", lat: 46.51, lon: 11.36 },
    { id: "3", name: "C", place: "Bozen", lat: 46.52, lon: 11.37 },
  ];

  test("ohne aktive Haltestelle ist alles normal sichtbar, nichts gedämpft", () => {
    const { active, normal, muted } = partitionStops(stops, []);
    expect(active).toHaveLength(0);
    expect(normal).toHaveLength(3);
    expect(muted).toHaveLength(0);
  });

  test("mit Route wird der Rest gedämpft", () => {
    const { normal, muted } = partitionStops(stops, [], true);
    expect(normal).toHaveLength(0);
    expect(muted).toHaveLength(3);
  });

  test("Start und Ziel sind aktiv, der Rest ausgegraut", () => {
    const { active, muted } = partitionStops(stops, ["1", null, "3"]);
    expect(active.map((stop) => stop.id)).toEqual(["1", "3"]);
    expect(muted.map((stop) => stop.id)).toEqual(["2"]);
  });

  test("unbekannte IDs grauen alles aus, weil eine Auswahl existiert", () => {
    const { active, muted } = partitionStops(stops, ["999"]);
    expect(active).toHaveLength(0);
    expect(muted).toHaveLength(3);
  });
});
