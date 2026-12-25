import { describe, expect, it } from "vitest";
import { buildReport } from "../report";
import type { DayDoc } from "../types";

const day1: DayDoc = {
  v: 1,
  c: {
    "api|vehicles": 100,
    "api|connections": 10,
    "api|departures": 4,
    "api_err|connections:502": 1,
    "search|1>2": 3,
    "search|2>3": 1,
    "stop|1": 5,
    "stop|2": 4,
    "stop|3": 1,
    "option|direction=departure": 4,
    "option|direction=arrival": 1,
    "option|maxChanges=1": 2,
    "option|maxChanges=standard": 3,
    "option|modes=bus,train": 2,
    "option|modes=alle": 1,
    "option|barriere=wheelchair": 1,
    "locale|de": 9,
    "locale|it": 1,
    "companion|start": 2,
    "companion|finish": 1,
    "push|subscribe": 3,
    "push|unsubscribe": 1,
    "device|register": 1,
    "unbekannt|egal": 99,
  },
  s: { "Fr-07": 5, "Mo-18": 2 },
};

const day2: DayDoc = {
  v: 1,
  c: { "api|stops": 2, "stop|1": 1 },
  s: { "Sa-09": 4 },
};

const report = buildReport({
  days: ["2026-12-25", "2026-12-26"],
  docs: [day1, day2],
  visitors: [7, 5],
  labels: { "stop|1": "Bozen, Busbahnhof", "stop|2": "Meran, Bahnhof" },
  live: { companions: 2, pushSubscriptions: 40, devices: 3 },
  generatedAt: "2026-12-26T10:00:00.000Z",
});

describe("Bericht", () => {
  it("summiert die Kennzahlen über die Tage", () => {
    expect(report.totals.api).toBe(116);
    expect(report.totals.errors).toBe(1);
    expect(report.totals.searches).toBe(4);
    expect(report.totals.departures).toBe(4);
    expect(report.totals.stops).toBe(11);
    expect(report.totals.visitors).toBe(12);
    expect(report.totals.companionsStarted).toBe(2);
    expect(report.totals.companionsFinished).toBe(1);
    expect(report.totals.pushSubscribed).toBe(3);
    expect(report.totals.pushUnsubscribed).toBe(1);
    expect(report.totals.devicesRegistered).toBe(1);
  });

  it("ordnet Routen nach Aufrufen und hängt Fehler an", () => {
    expect(report.routes.map((route) => route.key)).toEqual([
      "vehicles",
      "connections",
      "departures",
      "stops",
    ]);
    const connections = report.routes.find((route) => route.key === "connections");
    expect(connections?.errors).toBe(1);
    expect(connections?.label).toBe("Verbindungssuche");
  });

  it("zeigt Haltestellen mit EFA-Namen und Fallback auf die ID", () => {
    expect(report.stops[0]).toEqual({
      key: "1",
      label: "Bozen, Busbahnhof",
      count: 6,
    });
    expect(report.stops.find((stop) => stop.key === "3")?.label).toBe("3");
  });

  it("beschriftet Verbindungspaare mit beiden Namen", () => {
    expect(report.pairs[0]?.label).toBe("Bozen, Busbahnhof → Meran, Bahnhof");
    expect(report.pairs[0]?.count).toBe(3);
  });

  it("gruppiert die Suchmaske und übersetzt Werte", () => {
    const direction = report.options.find((group) => group.group === "direction");
    expect(direction?.values[0]).toEqual({ key: "departure", label: "Abfahrt", count: 4 });

    const changes = report.options.find((group) => group.group === "maxChanges");
    // „1“ ist hier eine Zahl, kein Ja/Nein.
    expect(changes?.values.find((value) => value.key === "1")?.label).toBe("1");

    const modes = report.options.find((group) => group.group === "modes");
    expect(modes?.values.find((value) => value.key === "bus,train")?.label).toBe(
      "Bus + Zug",
    );
    expect(modes?.values.find((value) => value.key === "alle")?.label).toBe(
      "Alle (kein Filter)",
    );

    const barrier = report.options.find((group) => group.group === "barriere");
    expect(barrier?.values[0]?.label).toBe("Rollstuhl");
  });

  it("übernimmt das Wochentag×Stunde-Raster", () => {
    expect(report.slots).toEqual([
      { weekday: 0, hour: 18, count: 2 },
      { weekday: 4, hour: 7, count: 5 },
      { weekday: 5, hour: 9, count: 4 },
    ]);
  });

  it("reicht die Live-Zahlen durch", () => {
    expect(report.live).toEqual({ companions: 2, pushSubscriptions: 40, devices: 3 });
  });

  it("bleibt bei leeren Daten leer statt kaputt", () => {
    const empty = buildReport({ days: [], docs: [], visitors: [], labels: {} });
    expect(empty.totals.api).toBe(0);
    expect(empty.routes).toEqual([]);
    expect(empty.days).toEqual([]);
    expect(empty.live).toEqual({
      companions: null,
      pushSubscriptions: null,
      devices: null,
    });
  });
});
