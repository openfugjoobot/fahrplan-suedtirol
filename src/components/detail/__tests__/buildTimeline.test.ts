import { describe, expect, test } from "vitest";
import type { Connection, Leg } from "@/domain/connection";
import { buildTimeline } from "../buildTimeline";

const leg = (overrides: Partial<Leg> = {}): Leg => ({
  line: "201",
  product: "Regionalbus",
  destination: "Meran",
  durationMin: 22,
  departure: {
    name: "Bozen, Bahnhof",
    platform: "C",
    planned: "21:18",
    realtime: "21:24",
    punctuality: { kind: "known", delayMin: 6 },
    cancelled: false,
  },
  arrival: {
    name: "Terlan, Dorf",
    platform: null,
    planned: "21:40",
    realtime: "21:42",
    punctuality: { kind: "known", delayMin: 2 },
    cancelled: false,
  },
  intermediate: ["Bozen, Grieser Platz", "Terlan, Schule"],
  ...overrides,
});

const connection = (legs: Leg[]): Connection => ({
  depart: "21:18",
  arrive: "22:05",
  duration: "00:47",
  interchange: legs.length - 1,
  legs,
});

describe("buildTimeline", () => {
  test("setzt je Etappe Fahrt, Umstieg und Wartezeit in die richtige Reihenfolge", () => {
    const steps = buildTimeline(
      connection([
        leg(),
        leg({
          line: "120",
          product: "Regionalzug",
          departure: { name: "Terlan, Dorf", platform: "2", planned: "21:50", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
          arrival: { name: "Meran, Bahnhof", platform: "1", planned: "22:05", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
          intermediate: [],
        }),
      ]),
    );

    expect(steps.map((step) => step.kind)).toEqual([
      "stop",
      "ride",
      "stop",
      "transfer",
      "stop",
      "ride",
      "stop",
    ]);
    expect(steps.filter((step) => step.kind === "transfer")).toHaveLength(1);
  });

  test("Wartezeit ist die Lücke zwischen Ankunft und nächster Abfahrt", () => {
    const steps = buildTimeline(
      connection([
        leg(),
        leg({
          departure: { name: "Terlan, Dorf", platform: null, planned: "21:50", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
          arrival: { name: "Meran, Bahnhof", platform: null, planned: "22:05", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
          intermediate: [],
        }),
      ]),
    );

    const transfer = steps.find((step) => step.kind === "transfer");
    expect(transfer).toMatchObject({ kind: "transfer", waitMinutes: 8 });
  });

  test("Fußweg wird als eigener Schritt mit gestrichelter Linie markiert", () => {
    const steps = buildTimeline(
      connection([
        leg({
          line: "",
          product: "Fußweg",
          modeType: "100",
          durationMin: 4,
          intermediate: [],
        }),
        leg({
          departure: { name: "Terlan, Dorf", platform: null, planned: "21:50", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
          arrival: { name: "Meran, Bahnhof", platform: null, planned: "22:05", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
          intermediate: [],
        }),
      ]),
    );

    const ride = steps.find((step) => step.kind === "ride");
    expect(ride).toMatchObject({ kind: "ride", walking: true });
  });

  test("eine einzelne Etappe hat keinen Umstiegsschritt", () => {
    const steps = buildTimeline(connection([leg()]));
    expect(steps.filter((step) => step.kind === "transfer")).toHaveLength(0);
  });
});
