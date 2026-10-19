import { describe, expect, test } from "vitest";
import type { Departure } from "@/domain/departure";
import { sortDepartures, shortLine } from "../departureView";

const dep = (planned: string, realtime: string | null, line = "201"): Departure => ({
  line,
  product: "Regionalbus",
  destination: "Meran",
  planned,
  realtime,
  punctuality: realtime ? { kind: "known", delayMin: 2 } : { kind: "unknown" },
  platform: null,
  countdownMin: null,
});

describe("departureView", () => {
  test("kurze Linienbezeichnung entfernt Produktnamen", () => {
    expect(shortLine("R 17149 Treno regionale")).toBe("R 17149");
    expect(shortLine("201")).toBe("201");
    expect(shortLine("")).toBe("—");
  });

  test("sortiert nach erwarteter Zeit, nicht nach Planzeit", () => {
    const list = [dep("21:20", "21:35"), dep("21:25", "21:25"), dep("21:30", null)];
    expect(sortDepartures(list).map((d) => d.planned)).toEqual(["21:25", "21:30", "21:20"]);
  });

  test("ohne Echtzeit zählt die Planzeit", () => {
    const list = [dep("21:10", null), dep("21:20", "21:22")];
    expect(sortDepartures(list).map((d) => d.planned)).toEqual(["21:10", "21:20"]);
  });
});
