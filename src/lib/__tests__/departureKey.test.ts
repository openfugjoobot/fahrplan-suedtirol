import { describe, expect, test } from "vitest";
import { departureKey } from "@/lib/departureKey";
import type { Departure } from "@/domain/departure";

const basis: Departure = {
  line: "201",
  product: "Bus",
  destination: "Meran",
  planned: "2026-12-12T08:15:00",
  realtime: null,
  stopId: "stop-1",
  punctuality: { kind: "unknown" },
  platform: null,
  countdownMin: null,
};

describe("departureKey", () => {
  test("bleibt gleich, wenn die Zeile in der Liste nachrückt", () => {
    // Der Index ist bewusst kein Teil des Keys: sonst mountet React die Zeile
    // beim nächsten Poll neu und die Eintrittsanimation läuft erneut.
    expect(departureKey(basis)).toBe(departureKey({ ...basis }));
  });

  test("nutzt die Fahrtkennung, wenn EFA sie liefert", () => {
    expect(departureKey({ ...basis, tripKey: "trip-9" })).toContain("trip-9");
  });

  test("trennt gleiche Linie zur gleichen Zeit an verschiedenen Haltestellen", () => {
    expect(departureKey({ ...basis, stopId: "a" })).not.toBe(
      departureKey({ ...basis, stopId: "b" }),
    );
  });

  test("kommt ohne Planzeit aus", () => {
    expect(departureKey({ ...basis, planned: null })).toContain("201");
  });
});
