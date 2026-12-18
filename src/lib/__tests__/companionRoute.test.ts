import { describe, expect, it } from "vitest";
import type { CompanionPlan } from "@/domain/companion";
import { connectionFromPlan } from "../companionRoute";

const plan: CompanionPlan = {
  id: "plan-1",
  createdAt: 0,
  origin: { id: "a", name: "Bozen, Bahnhof" },
  destination: { id: "d", name: "Bozen, Bahnhof" },
  legs: [
    {
      index: 0,
      line: "201",
      direction: "Meran",
      product: "Bus",
      mot: "5",
      from: { id: "a", name: "Bozen, Bahnhof", planned: "10:05", platform: "C", coords: "11.3,46.4" },
      to: { id: "b", name: "Meran, Bahnhof", planned: "10:40", coords: "11.5,46.6" },
      stops: [
        { id: "a", name: "Bozen, Bahnhof", planned: "10:05", platform: "C", coords: "11.3,46.4" },
        { id: "m", name: "Terlan", planned: "10:25", coords: "11.4,46.5" },
        { id: "b", name: "Meran, Bahnhof", planned: "10:40", coords: "11.5,46.6" },
      ],
    },
    {
      index: 1,
      line: "202",
      direction: "Bozen",
      product: "Bus",
      mot: "5",
      from: { id: "b", name: "Meran, Bahnhof", planned: "10:45", platform: "1", coords: "11.5,46.6" },
      to: { id: "d", name: "Bozen, Bahnhof", planned: "11:20", coords: "11.7,46.8" },
      stops: [
        { id: "b", name: "Meran, Bahnhof", planned: "10:45", platform: "1", coords: "11.5,46.6" },
        { id: "n", name: "Lana", planned: "11:00", coords: "11.6,46.7" },
        { id: "d", name: "Bozen, Bahnhof", planned: "11:20", coords: "11.7,46.8" },
      ],
    },
  ],
  leadMinutes: 5,
  alightStopsBefore: 2,
  noticeKeys: [],
};

const live = {
  legIndex: 0,
  platform: "C",
  cancelled: false,
  run: {
    destination: "Meran",
    lineName: "201",
    path: "11.1,46.2 11.3,46.4 11.4,46.5 11.5,46.6 11.8,46.9",
    stops: [
      { id: "x", name: "Bozen, Busbahnhof", time: "10:00", delayMin: 0, coords: "11.1,46.2" },
      { id: "a", name: "Bozen, Bahnhof", time: "10:05", delayMin: 2, platform: "C", coords: "11.3,46.4" },
      { id: "m", name: "Terlan", time: "10:25", delayMin: 2, coords: "11.4,46.5" },
      { id: "b", name: "Meran, Bahnhof", time: "10:40", delayMin: 2, coords: "11.5,46.6" },
      { id: "y", name: "Meran, Zentrum", time: "10:50", delayMin: 2, coords: "11.8,46.9" },
    ],
  },
};

describe("connectionFromPlan", () => {
  it("baut ALLE Etappen fuer die Karte", () => {
    const connection = connectionFromPlan(plan, live);
    expect(connection?.legs).toHaveLength(2);
    expect(connection?.interchange).toBe(1);
    expect(connection?.depart).toBe("10:05");
    expect(connection?.arrive).toBe("11:20");
  });

  it("kuerzt die Live-Fahrspur auf Ein- und Ausstieg", () => {
    const connection = connectionFromPlan(plan, live);
    const path = connection?.legs[0].path ?? "";
    expect(path.startsWith("11.3,46.4")).toBe(true);
    expect(path.endsWith("11.5,46.6")).toBe(true);
    // Die Punkte vor dem Einstieg und nach dem Ausstieg gehoeren nicht dazu.
    expect(path).not.toContain("11.1,46.2");
    expect(path).not.toContain("11.8,46.9");
  });

  it("zeichnet die uebrigen Etappen aus ihren Halten", () => {
    const connection = connectionFromPlan(plan, live);
    expect(connection?.legs[1].path).toBe("11.5,46.6 11.6,46.7 11.7,46.8");
    expect(connection?.legs[1].intermediateStops.map((stop) => stop.name)).toEqual(["Lana"]);
  });

  it("liefert auch ohne Live-Verlauf den ganzen Weg", () => {
    const connection = connectionFromPlan(plan, null);
    expect(connection?.legs).toHaveLength(2);
    expect(connection?.legs[0].path).toBe("11.3,46.4 11.4,46.5 11.5,46.6");
    expect(connection?.legs[0].departure?.punctuality).toEqual({ kind: "unknown" });
  });

  it("nimmt die EFA-Fahrspur aus dem Plan, wenn kein Live-Verlauf da ist", () => {
    const withPath = {
      ...plan,
      legs: [
        { ...plan.legs[0], path: "11.3,46.4 11.35,46.45 11.5,46.6" },
        plan.legs[1],
      ],
    };
    const connection = connectionFromPlan(withPath, null);
    expect(connection?.legs[0].path).toBe("11.3,46.4 11.35,46.45 11.5,46.6");
  });

  it("gibt Fussweg-Etappen ihre Gattung mit, damit die Karte sie punktiert zeichnet", () => {
    const walkPlan: CompanionPlan = {
      ...plan,
      legs: [
        {
          ...plan.legs[0],
          walk: true,
          line: "",
          product: "Fußweg",
          modeType: "100",
          mot: undefined,
        },
      ],
    };
    const connection = connectionFromPlan(walkPlan, null);
    expect(connection?.legs[0].modeType).toBe("100");
  });
});
