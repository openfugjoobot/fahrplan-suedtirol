import { describe, expect, it } from "vitest";
import { mapVehicles } from "../vehicles";
import fixture from "../../__fixtures__/vehicles.ok.json";

/**
 * SIRI-VM (`/siri-lite/vehicle-monitoring`) → `Vehicle`.
 *
 * Der Mitschnitt enthält Absicht: sieben Betreiber, drei doppelte
 * `VehicleRef` (BGP 8211/8212, SASA 469), Fahrzeuge am Halt und ein
 * Fahrzeug ohne `VehicleLocation`.
 */
describe("mapVehicles", () => {
  const vehicles = mapVehicles(fixture);

  it("liest Position, Linie und Richtung", () => {
    const first = vehicles[0];
    expect(first.line).toBe("313");
    expect(first.direction).toBe("Pflersch Val di Fleres");
    expect(first.operator).toBe("RAI");
    expect(first.lat).toBeCloseTo(46.9176, 4);
    expect(first.lon).toBeCloseTo(11.4442, 4);
  });

  it("nimmt die DatedVehicleJourneyRef als Schluessel", () => {
    expect(vehicles[0].id).toBe(
      "111126_RAI_313_1550962119242155097_it:apb:ServiceJourney:85313-Rainer-33-2-68820:27",
    );
  });

  it("gibt doppelten VehicleRefs verschiedene Schluessel", () => {
    const bgp = vehicles.filter((v) => v.operator === "BGP" && v.vehicleRef === "8211");
    expect(bgp.length).toBeGreaterThan(1);
    expect(new Set(bgp.map((v) => v.id)).size).toBe(bgp.length);
  });

  it("rechnet ISO-Dauer in Sekunden", () => {
    expect(vehicles.map((v) => v.delaySec)).toContain(30);
    expect(vehicles.every((v) => v.delaySec === null || Number.isFinite(v.delaySec))).toBe(true);
  });

  it("erkennt ein Fahrzeug am Halt", () => {
    expect(vehicles.some((v) => v.atStop)).toBe(true);
  });

  it("laesst den Stop-Ref byte-gleich, auch mit Prefix", () => {
    // Beide Schreibweisen aus dem Feed, jede exakt wie geliefert.
    expect(vehicles.some((v) => v.nextStopRef === "it:apb:ScheduledStopPoint:it:22021:1899:1:41078")).toBe(true);
    expect(vehicles.some((v) => v.nextStopRef === "it:22021:2164:0:2760")).toBe(true);
    expect(vehicles.some((v) => v.nextStopRef === "it:apb:ScheduledStopPoint:it:22021:1391:0:7939")).toBe(true);
  });

  it("markiert nur STA-Fahrten als Zug", () => {
    const sta = vehicles.filter((v) => v.operator === "STA");
    expect(sta.length).toBeGreaterThan(0);
    expect(sta.every((v) => v.train)).toBe(true);
    expect(vehicles.filter((v) => v.operator !== "STA").every((v) => !v.train)).toBe(true);
  });

  it("uebernimmt den Stand der Meldung", () => {
    expect(vehicles[0].recordedAt).toBe("2026-11-11T18:10:42.647029Z");
  });

  it("wirft Fahrzeuge ohne Position und ohne Schluessel weg", () => {
    const broken = {
      ServiceDelivery: {
        VehicleMonitoringDelivery: {
          VehicleActivity: [
            {
              RecordedAtTime: "2026-11-11T18:00:00Z",
              MonitoredVehicleJourney: {
                PublishedLineName: "1",
                Frame: {},
                FramedVehicleJourneyRef: { DatedVehicleJourneyRef: "x1" },
                VehicleLocation: { Longitude: "11.3", Latitude: "46.5" },
              },
            },
            {
              RecordedAtTime: "2026-11-11T18:00:00Z",
              MonitoredVehicleJourney: {
                PublishedLineName: "2",
                FramedVehicleJourneyRef: { DatedVehicleJourneyRef: "x2" },
              },
            },
            {
              RecordedAtTime: "2026-11-11T18:00:00Z",
              MonitoredVehicleJourney: {
                PublishedLineName: "3",
                VehicleLocation: { Longitude: "11.3", Latitude: "46.5" },
              },
            },
          ],
        },
      },
    };
    const mapped = mapVehicles(broken);
    expect(mapped.map((v) => v.id)).toEqual(["x1"]);
  });

  it("vertraegt eine leere oder unbekannte Antwort", () => {
    expect(mapVehicles({})).toEqual([]);
    expect(mapVehicles(null)).toEqual([]);
    expect(
      mapVehicles({ ServiceDelivery: { VehicleMonitoringDelivery: {} } }),
    ).toEqual([]);
  });
});
