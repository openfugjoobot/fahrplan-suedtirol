import { describe, expect, it } from "vitest";
import { FOLLOW_DEFAULTS, needsRecenter } from "../followVehicle";

/**
 * „Folgen" soll das Fahrzeug in der Mitte halten, ohne bei jedem Tick zu
 * springen (Wunsch 12.11.). Die Toleranz entscheidet, wann die Karte nachzieht.
 */
describe("needsRecenter", () => {
  it("lässt kleine Verschiebungen in Ruhe", () => {
    expect(needsRecenter(10, 20)).toBe(false);
    expect(needsRecenter(60, 60)).toBe(false);
  });

  it("holt nach, sobald der Bus aus der Toleranz läuft", () => {
    expect(needsRecenter(200, 0)).toBe(true);
    expect(needsRecenter(0, 200)).toBe(true);
  });

  it("rechnet den Abstand zweidimensional", () => {
    // 100/100 ist euklidisch ~141 px — über 120, obwohl jede Achse darunter
    // liegt. Eine Achsenprüfung würde hier fälschlich stehenbleiben.
    expect(needsRecenter(100, 100)).toBe(true);
  });

  it("nimmt eine eigene Toleranz", () => {
    expect(needsRecenter(50, 0, 40)).toBe(true);
    expect(needsRecenter(50, 0, 400)).toBe(false);
  });

  it("benutzt 120 px als Vorgabe", () => {
    expect(FOLLOW_DEFAULTS.tolerancePx).toBe(120);
  });
});
