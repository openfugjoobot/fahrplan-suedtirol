import { describe, expect, it } from "vitest";
import type { Vehicle } from "@/domain/vehicle";
import { resolveOpenVehicle } from "../openVehicle";

/**
 * Der Fehler vom 12.11.: Sobald ein Fahrzeug in EINEM Tick fehlte (Feed
 * liefert es nicht mit), wurde das Popup geschlossen und die Referenz
 * geleert — die Auswahl blieb aber stehen. Der naechste Tipp fand dann
 * "id gleich" und oeffnete nie wieder ein Popup.
 */
const vehicle = (id: string): Vehicle => ({
  id,
  line: "1",
  direction: "x",
  operator: "SASA",
  vehicleRef: "1",
  lat: 46.5,
  lon: 11.3,
  delaySec: 0,
  nextStopRef: "it:22021:1:0:1",
  atStop: false,
  recordedAt: "2026-11-12T05:00:00Z",
  train: false,
});

describe("resolveOpenVehicle", () => {
  it("traegt das angetippte Fahrzeug, solange es im Feed ist", () => {
    expect(resolveOpenVehicle("a", [vehicle("a")], null, 0).vehicle?.id).toBe("a");
  });

  it("behaelt das Popup bei einem einzelnen Aussetzer", () => {
    const result = resolveOpenVehicle("a", [vehicle("b")], vehicle("a"), 0);
    expect(result.vehicle?.id).toBe("a");
    expect(result.forget).toBe(false);
  });

  it("schliesst nach drei Ticks ohne das Fahrzeug", () => {
    expect(resolveOpenVehicle("a", [], vehicle("a"), 0).forget).toBe(false);
    expect(resolveOpenVehicle("a", [], vehicle("a"), 1).forget).toBe(false);
    const gone = resolveOpenVehicle("a", [], vehicle("a"), 2);
    expect(gone.forget).toBe(true);
    expect(gone.vehicle).toBeNull();
  });

  it("traegt nichts ohne Auswahl", () => {
    expect(resolveOpenVehicle(null, [vehicle("a")], null, 0).vehicle).toBeNull();
  });

  it("wechselt zu einem anderen angetippten Fahrzeug", () => {
    const result = resolveOpenVehicle("b", [vehicle("a"), vehicle("b")], vehicle("a"), 0);
    expect(result.vehicle?.id).toBe("b");
  });
});
