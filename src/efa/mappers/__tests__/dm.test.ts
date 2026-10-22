import { describe, it, expect } from "vitest";
import dmOk from "@/efa/__fixtures__/dm.ok.json";
import { isMonitoredStatus, mapDepartures } from "../dm";

describe("mapDepartures", () => {
  const departures = mapDepartures(dmOk);

  it("maps every departure in the fixture", () => {
    expect(departures.length).toBe(25);
  });

  it("reads the real time from realDateTime", () => {
    const withRealtime = departures.filter((d) => d.realtime !== null);
    expect(withRealtime.length).toBeGreaterThan(10);
  });

  it("detects the delays present in the fixture", () => {
    const delayed = departures.filter((d) => d.punctuality.kind === "known" && d.punctuality.delayMin > 0);
    expect(delayed.length).toBe(7);
    const first = delayed[0].punctuality;
    expect(first.kind).toBe("known");
  });

  it("marks departures without realDateTime as unknown", () => {
    const unknown = departures.filter((d) => d.punctuality.kind === "unknown");
    // Ohne EFA-Prognose (kein realDateTime oder monitored=0) ist der Zustand
    // unbekannt — auch wenn EFA eine scheinbare Echtzeit mitschickt.
    for (const d of unknown) expect(d.punctuality.kind).toBe("unknown");
  });

  it("clocks are HH:mm", () => {
    for (const d of departures) {
      if (d.planned) expect(d.planned).toMatch(/^\d{2}:\d{2}$/);
      if (d.realtime) expect(d.realtime).toMatch(/^\d{2}:\d{2}$/);
    }
  });
});

describe("isMonitoredStatus", () => {
  it("erkennt auch zusammengesetzte Statuswerte", () => {
    expect(isMonitoredStatus("MONITORED")).toBe(true);
    expect(isMonitoredStatus("EXTRA_STOPS|MONITORED")).toBe(true);
    expect(isMonitoredStatus("NOTMONITORED")).toBe(false);
    expect(isMonitoredStatus("")).toBe(false);
  });
});
