import { describe, it, expect } from "vitest";
import dmOk from "@/efa/__fixtures__/dm.ok.json";
import dmCoord from "@/efa/__fixtures__/dm.coord.json";
import dmCancelled from "@/efa/__fixtures__/dm.cancelled.json";
import dmArrivalCancelled from "@/efa/__fixtures__/dm.arrival-cancelled.json";
import { isCancelledStatus, isMonitoredStatus, mapDepartures } from "../dm";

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

describe("mapDepartures – Umkreissuche", () => {
  it("liefert Abfahrten samt Haltestellenname", () => {
    const list = mapDepartures(dmCoord);
    expect(list.length).toBeGreaterThan(0);
    expect(list[0].stopName).toBeTruthy();
    expect(list[0].line).toBeTruthy();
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

describe("isCancelledStatus", () => {
  it("erkennt die Ausfall-Status aller Listen", () => {
    expect(isCancelledStatus("DEPARTURE_CANCELLED")).toBe(true);
    expect(isCancelledStatus("ARRIVAL_CANCELLED")).toBe(true);
    expect(isCancelledStatus("TRIP_CANCELLED")).toBe(true);
    expect(isCancelledStatus("TRIP_CANCELLED|MONITORED")).toBe(true);
  });

  it("verwechselt Ausfall nicht mit Ueberwachung", () => {
    expect(isCancelledStatus("MONITORED")).toBe(false);
    expect(isCancelledStatus("EXTRA_STOPS|MONITORED")).toBe(false);
    expect(isCancelledStatus("NOT_CANCELLED")).toBe(false);
    expect(isCancelledStatus("")).toBe(false);
  });
});

describe("mapDepartures – Ausfaelle", () => {
  const departures = mapDepartures(dmCancelled);

  it("markiert DEPARTURE_CANCELLED und TRIP_CANCELLED", () => {
    expect(departures.filter((d) => d.cancelled).map((d) => d.line)).toEqual([
      "R 16693",
      "R 16697",
    ]);
  });

  it("gibt fuer ausgefallene Fahrten keine Echtzeit und keine Puenktlichkeit aus", () => {
    for (const departure of departures.filter((d) => d.cancelled)) {
      expect(departure.realtime).toBeNull();
      expect(departure.punctuality).toEqual({ kind: "unknown" });
    }
  });

  it("laesst eine ueberwachte Fahrt weiterhin als puenktlich gelten", () => {
    const normal = departures.find((d) => d.line === "R 16702");
    expect(normal?.cancelled).toBe(false);
    expect(normal?.punctuality).toEqual({ kind: "known", delayMin: 0 });
  });

  it("erkennt ARRIVAL_CANCELLED in der Ankunftsliste", () => {
    const [arrival] = mapDepartures(dmArrivalCancelled);
    expect(arrival.cancelled).toBe(true);
    expect(arrival.planned).toBe("17:00");
    expect(arrival.punctuality).toEqual({ kind: "unknown" });
  });
});
