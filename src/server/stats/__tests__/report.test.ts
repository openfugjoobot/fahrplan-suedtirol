import { describe, expect, it } from "vitest";
import { buildReport } from "../report";
import type { DayDoc } from "../types";

const day1: DayDoc = {
  v: 1,
  c: {
    "api|vehicles": 100,
    "api|connections": 10,
    // 4 App + 5 Landing Page (Ring/Ticker); zählt für die KPI als App.
    "api|departures": 9,
    "api_err|connections:502": 1,
    "search|1>2": 3,
    "search|2>3": 1,
    "search|landing:66002958>66002202": 1,
    "stop|1": 5,
    "stop|2": 4,
    "stop|3": 1,
    "stop|landing:66002202": 5,
    "source|landing": 6,
    "source|landing-connections": 1,
    "source|landing-departures": 5,
    // Altbestand: Filter wurden früher erfasst, das Dashboard ignoriert sie.
    "option|direction=departure": 4,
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
  labels: {
    "stop|1": "Bozen, Busbahnhof",
    "stop|2": "Meran, Bahnhof",
    "stop|66002958": "Bozen, Busbahnhof",
    "stop|landing:66002202": "Bozen, Drususallee",
  },
  live: { companions: 2, pushSubscriptions: 40, devices: 3 },
  generatedAt: "2026-12-26T10:00:00.000Z",
});

describe("Bericht", () => {
  it("summiert die Kennzahlen über die Tage", () => {
    expect(report.totals.api).toBe(21);
    expect(report.totals.errors).toBe(1);
    expect(report.totals.searches).toBe(4);
    // Abfahrten: 9 Aufrufe minus 5 der Landing Page.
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
    // `api|vehicles` steht in den Daten, zählt aber nicht (Poller).
    expect(report.routes.map((route) => route.key)).toEqual([
      "connections",
      "departures",
      "stops",
    ]);
    const connections = report.routes.find((route) => route.key === "connections");
    expect(connections?.errors).toBe(1);
    expect(connections?.label).toBe("Verbindungssuche");
  });

  it("zeigt Haltestellen mit EFA-Namen, sonst einen Hinweis statt der ID", () => {
    expect(report.stops[0]).toEqual({
      key: "1",
      label: "Bozen, Busbahnhof",
      count: 6,
    });
    expect(report.stops.find((stop) => stop.key === "3")?.label).toBe(
      "unbekannte Haltestelle",
    );
  });

  it("trennt die Landing Page von der App-Nutzung", () => {
    // Die Drususallee der Demo-Linie steht nicht in der App-Rangliste.
    expect(report.stops.map((stop) => stop.key)).not.toContain("66002202");
    expect(report.stops.map((stop) => stop.key)).not.toContain("landing:66002202");

    expect(report.landing).toMatchObject({
      requests: 6,
      connections: 1,
      departures: 5,
    });
    expect(report.landing.stops).toEqual([
      { key: "66002202", label: "Bozen, Drususallee", count: 5 },
    ]);
    expect(report.landing.pairs[0]?.label).toBe(
      "Bozen, Busbahnhof → Bozen, Drususallee",
    );
  });

  it("beschriftet Verbindungspaare mit beiden Namen", () => {
    expect(report.pairs[0]?.label).toBe("Bozen, Busbahnhof → Meran, Bahnhof");
    expect(report.pairs[0]?.count).toBe(3);
  });

  it("ignoriert alte Filterzähler", () => {
    /*
      `option|…` wurde früher erfasst. Die Zähler bleiben bis zum Ablauf in
      Redis, dürfen den Bericht aber nicht mehr verändern.
    */
    expect(report.totals.searches).toBe(4);
    expect(report.totals.api).toBe(21);
  });

  it("zeigt keine nackten IDs als Haltestelle", () => {
    const doc: DayDoc = { v: 1, c: { "stop|66009999": 2 }, s: {} };
    const r = buildReport({
      days: ["2026-12-25"],
      docs: [doc],
      visitors: [0],
      labels: { "stop|66009999": "66009999" },
    });
    expect(r.stops[0]).toEqual({
      key: "66009999",
      label: "unbekannte Haltestelle",
      count: 2,
    });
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
    expect(empty.landing).toEqual({
      requests: 0,
      connections: 0,
      departures: 0,
      stops: [],
      pairs: [],
    });
    expect(empty.live).toEqual({
      companions: null,
      pushSubscriptions: null,
      devices: null,
    });
  });
});
