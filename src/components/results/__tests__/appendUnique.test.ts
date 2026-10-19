import { describe, expect, test } from "vitest";
import type { Connection } from "@/domain/connection";
import { appendUnique } from "../appendUnique";

const conn = (depart: string, arrive: string): Connection => ({
  depart,
  arrive,
  duration: "00:30",
  interchange: 0,
  legs: [],
});

describe("appendUnique", () => {
  test("übernimmt neue Verbindungen und entfernt Doppelte", () => {
    const existing = [conn("10:00", "10:30"), conn("10:15", "10:45")];
    const next = appendUnique(existing, [conn("10:15", "10:45"), conn("10:30", "11:00")]);

    expect(next.map((c) => c.depart)).toEqual(["10:00", "10:15", "10:30"]);
  });

  test("sortiert nach Abfahrt, auch wenn frühere Treffer nachkommen", () => {
    const existing = [conn("10:00", "10:30")];
    const next = appendUnique(existing, [conn("09:45", "10:15")]);

    expect(next.map((c) => c.depart)).toEqual(["09:45", "10:00"]);
  });

  test("leere Ergänzung ändert nichts", () => {
    const existing = [conn("10:00", "10:30")];
    expect(appendUnique(existing, [])).toHaveLength(1);
  });

  test("gleiche Abfahrt aber andere Ankunft zählt als eigene Verbindung", () => {
    const existing = [conn("10:00", "10:30")];
    expect(appendUnique(existing, [conn("10:00", "10:45")])).toHaveLength(2);
  });
});
