import { describe, expect, it } from "vitest";
import type { CompanionLeg, CompanionState } from "@/domain/companion";
import type { CompanionLive, CompanionPosition } from "@/hooks/useCompanion";
import { COMPANION } from "@/domain/companion";
import {
  gpsStopIndex,
  journeyProgress,
  legStatus,
  planStop,
  roleOfRow,
  rowsFor,
  summaryClock,
  type Row,
} from "../rowModel";

/**
 * Die Zeilenlogik der Reiseuebersicht. Sie stand vorher mitten in
 * `CompanionView` und war nur ueber die Ansicht pruefbar — obwohl sie aus
 * Fehlermeldungen entstanden ist: Kette springt zu frueh vor, Etappenziel als
 * grauer Punkt, Fussweg endet als „naechster Halt".
 */

const leg: CompanionLeg = {
  index: 0,
  line: "201",
  direction: "Meran",
  product: "Bus",
  mot: "5",
  from: { id: "a", name: "Bozen, Bahnhof", planned: "10:05", coords: "11.358386,46.496637" },
  to: { id: "d", name: "Meran, Bahnhof", planned: "10:40", coords: "11.159,46.671" },
  stops: [
    { id: "a", name: "Bozen, Bahnhof", planned: "10:05", coords: "11.358386,46.496637" },
    { id: "b", name: "Bozen, Waltherplatz", planned: "10:15", coords: "11.354,46.498" },
    { id: "c", name: "Terlan", planned: "10:25", coords: "11.25,46.53" },
    { id: "d", name: "Meran, Bahnhof", planned: "10:40", coords: "11.159,46.671" },
  ],
};

const state = (over: Partial<CompanionState> = {}): CompanionState =>
  ({
    planId: "p",
    phase: "before-boarding",
    legIndex: 0,
    progressIndex: 0,
    lastFromDistanceM: null,
    lastToDistanceM: null,
    lastDelayMin: null,
    lastArrivalMin: null,
    sent: {},
    updatedAt: 0,
    revision: 0,
    ...over,
  }) as CompanionState;

const live = (stops: CompanionLive["run"]["stops"], legIndex = 0): CompanionLive => ({
  legIndex,
  run: { destination: "Meran", lineName: "201", path: null, stops },
  platform: null,
  cancelled: false,
});

const orte = (rows: Row[]) => rows.map((row) => `${row.id}:${row.status}`);

describe("rowsFor: vor dem Einstieg", () => {
  it("macht den ersten Halt zum Start und den letzten zum Ziel", () => {
    const rows = rowsFor(leg, state());
    expect(orte(rows)).toEqual(["a:start", "b:planned", "c:planned", "d:destination"]);
  });

  it("fuellt Zeiten aus dem Plan, ohne Verspaetung zu erfinden", () => {
    const rows = rowsFor(leg, state());
    expect(rows[1]).toMatchObject({ planned: "10:15", actual: null, delayMin: null });
  });

  it("faellt auf Start und Ziel zurueck, wenn die Etappe keine Halte mitbringt", () => {
    const ohneHalte: CompanionLeg = { ...leg, stops: undefined };
    expect(rowsFor(ohneHalte, state()).map((row) => row.id)).toEqual(["a", "d"]);
  });
});

describe("rowsFor: waehrend der Fahrt", () => {
  it("markiert gefahrene, aktuellen und naechsten", () => {
    // progressIndex ist der Index des Halts, an dem wir stehen: „c".
    // Das Ziel ist hier „next", nicht „destination" — die Zielmarkierung
    // kommt erst, wenn der letzte Halt erreicht ist (siehe naechster Test).
    const rows = rowsFor(leg, state({ phase: "riding", progressIndex: 2 }));
    expect(orte(rows)).toEqual(["a:passed", "b:passed", "c:current", "d:next"]);
  });

  it("bleibt am letzten Halt beim Ziel, nicht bei „current\"", () => {
    const rows = rowsFor(leg, state({ phase: "riding", progressIndex: 5 }));
    expect(orte(rows)).toEqual(["a:passed", "b:passed", "c:passed", "d:destination"]);
  });

  it("nimmt den Live-Verlauf und rechnet die Verspaetung in die Zeit", () => {
    const rows = rowsFor(
      leg,
      state({ phase: "riding" }),
      live([
        { id: "a", name: "Bozen, Bahnhof", time: "10:05", delayMin: 2, platform: "C", coords: "" },
        { id: "b", name: "Bozen, Waltherplatz", time: "10:15", delayMin: 3, platform: null, coords: "" },
        { id: "d", name: "Meran, Bahnhof", time: "10:40", delayMin: 4, platform: null, coords: "" },
      ]),
    );
    expect(rows.map((row) => row.id)).toEqual(["a", "b", "d"]);
    expect(rows[1]).toMatchObject({ planned: "10:15", actual: "10:18", delayMin: 3 });
  });

  it("ignoriert den Live-Verlauf einer ANDEREN Etappe", () => {
    const rows = rowsFor(
      leg,
      state({ phase: "riding" }),
      live([{ id: "x", name: "Woanders", time: "10:00", delayMin: 0, platform: null, coords: "" }], 1),
    );
    expect(rows.map((row) => row.id)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("rowsFor: Ortung im Fangbereich", () => {
  /*
    Gemeldet 19.12.: die Kette sprang schon Hunderte Meter vor dem Halt auf den
    naechsten. Im Fangbereich bleibt der Halt der naechste; der Standort-Marker
    steht davor.
  */
  const position = (lat: number, lon: number, accuracy = 5): CompanionPosition => ({
    lat,
    lon,
    accuracy,
  });

  it("behaelt den Halt im Fangbereich als naechsten", () => {
    // Genau auf Halt „b": der Standort steht vor „b", also ist „a" current.
    const rows = rowsFor(leg, state({ phase: "riding" }), null, position(46.498, 11.354));
    expect(orte(rows)).toEqual(["a:current", "b:next", "c:planned", "d:destination"]);
  });

  it("bleibt beim Ziel, wenn die Ortung dort steht", () => {
    const rows = rowsFor(leg, state({ phase: "riding" }), null, position(46.671, 11.159));
    expect(rows[rows.length - 1].status).toBe("destination");
  });

  it("ignoriert eine Ortung ausserhalb des Fangbereichs", () => {
    // Mitten im Wald: es gilt die Zeitrechnung (progressIndex), nicht die Ortung.
    const rows = rowsFor(leg, state({ phase: "riding", progressIndex: 1 }), null, position(47.5, 12.5));
    expect(orte(rows)).toEqual(["a:passed", "b:current", "c:next", "d:destination"]);
  });

  it("vergroessert den Fangbereich bei ungenauer Ortung", () => {
    const unsicher = gpsStopIndex(
      rowsFor(leg, state()),
      position(46.498, 11.354, COMPANION.stopRadiusM),
    );
    expect(unsicher).toBe(1);
  });
});

describe("rowsFor: abgeschlossen", () => {
  it("zeigt alle Halte als gefahren, das Ziel bleibt Ziel", () => {
    const rows = rowsFor(leg, state({ phase: "done" }));
    expect(orte(rows)).toEqual(["a:passed", "b:passed", "c:passed", "d:destination"]);
  });
});

describe("legStatus", () => {
  it("ordnet jede Etappe gegen die aktuelle ein", () => {
    const zweite: CompanionLeg = { ...leg, index: 1 };
    expect(legStatus(leg, state({ legIndex: 1 }))).toBe("done");
    expect(legStatus(zweite, state({ legIndex: 0 }))).toBe("planned");
    expect(legStatus(leg, state({ legIndex: 0, phase: "riding" }))).toBe("active");
    expect(legStatus(leg, state({ legIndex: 0, phase: "before-boarding" }))).toBe("next");
    expect(legStatus(leg, state({ legIndex: 0, phase: "cancelled" }))).toBe("cancelled");
    expect(legStatus(leg, state({ legIndex: 0, phase: "done" }))).toBe("done");
  });
});

describe("roleOfRow", () => {
  it("zeichnet den aktuellen Halt wie einen gefahrenen", () => {
    // Der „current" steht vor dem Standort-Marker, ist also hinter uns
    // (gemeldet 20.12.).
    expect(roleOfRow("current")).toBe("passed");
  });

  it("behaelt Start, Ziel und naechsten Halt als eigene Knoten", () => {
    expect(roleOfRow("start")).toBe("start");
    expect(roleOfRow("destination")).toBe("destination");
    expect(roleOfRow("next")).toBe("next");
    expect(roleOfRow("planned")).toBe("planned");
  });
});

describe("summaryClock", () => {
  it("nimmt die Planzeit ohne Live-Verlauf", () => {
    expect(summaryClock(leg, leg.from, null, false)).toBe("10:05");
  });

  it("nimmt die tatsaechliche Zeit, wenn der Verlauf zur Etappe gehoert", () => {
    const lauf = live([
      { id: "a", name: "Bozen", time: "10:05", delayMin: 3, platform: null, coords: "" },
      { id: "d", name: "Meran", time: "10:40", delayMin: 5, platform: null, coords: "" },
    ]);
    expect(summaryClock(leg, leg.from, lauf, false)).toBe("10:08");
    // Ziel (last): der letzte Halt des Verlaufs, nicht der erste.
    expect(summaryClock(leg, leg.to, lauf, true)).toBe("10:45");
  });

  it("bleibt ohne Etappe bei der Planzeit des Halts", () => {
    // Ohne Etappe gibt es keinen Live-Verlauf — dann gilt der Plan, nicht null.
    expect(summaryClock(undefined, leg.from, null, false)).toBe("10:05");
    // Ohne Halt gibt es gar keine Zeit.
    expect(summaryClock(leg, undefined, null, false)).toBeNull();
  });
});

describe("journeyProgress", () => {
  const plan = { id: "p", createdAt: 0, origin: { name: "A" }, destination: { name: "B" }, legs: [leg, { ...leg, index: 1 }], leadMinutes: 5, alightStopsBefore: 2, noticeKeys: [] };

  it("ist vor der Fahrt 0 und nach der Ankunft 1", () => {
    expect(journeyProgress(plan, state())).toBe(0);
    expect(journeyProgress(plan, state({ phase: "done" }))).toBe(1);
  });

  it("waechst mit den gefahrenen Halten der Etappe", () => {
    const anfang = journeyProgress(plan, state({ phase: "riding", progressIndex: 1 }));
    const spaeter = journeyProgress(plan, state({ phase: "riding", progressIndex: 3 }));
    expect(anfang).toBeGreaterThan(0);
    expect(spaeter).toBeGreaterThan(anfang);
    expect(spaeter).toBeLessThanOrEqual(0.5);
  });

  it("zaehlt Etappe und erreichten Halt zusammen", () => {
    /*
      Zwei Etappen, in der zweiten am ersten Halt: eine ganze Etappe (0,5) plus
      ein Halt von vier (0,25 von 0,5) — der Halt, an dem man steht, zaehlt als
      erreicht.
    */
    expect(
      journeyProgress(plan, state({ phase: "riding", legIndex: 1, progressIndex: 0 })),
    ).toBeCloseTo(0.625, 5);
  });
});

describe("planStop", () => {
  it("macht aus einem Planhalt eine Zeile ohne Ist-Zeit", () => {
    expect(planStop(leg.from)).toMatchObject({
      id: "a",
      name: "Bozen, Bahnhof",
      planned: "10:05",
      actual: null,
      status: "planned",
    });
  });
});
