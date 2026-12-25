import { describe, expect, it } from "vitest";
import { VEHICLE_POLL_MS } from "../useVehicles";

/**
 * Der Takt ist eine Produktentscheidung, kein Zufall: das SIRI-Feed liefert
 * nicht feiner, und häufiger zu fragen kostet nur Anfragen. Wer den Wert
 * senkt, soll hier bewusst scheitern.
 */
describe("Fahrzeug-Takt", () => {
  it("fragt höchstens alle 30 Sekunden", () => {
    expect(VEHICLE_POLL_MS).toBeGreaterThanOrEqual(30_000);
  });
});
