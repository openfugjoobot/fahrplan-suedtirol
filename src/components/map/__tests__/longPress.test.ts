import { describe, expect, it } from "vitest";
import { movedTooFar } from "../longPress";

/**
 * Ein Kartenpunkt entsteht nur nach bewusstem Halten — sonst löst jeder Tipp
 * einen Punkt aus (Wunsch 12.11.). Die Zeit wird in `useMapClick` gehalten;
 * hier steht nur die Abbruchregel: Zieht der Finger weiter, ist es eine
 * Kartenbewegung.
 */
describe("movedTooFar", () => {
  const start = { startedAt: 1000, x: 200, y: 300 };

  it("bricht bei einer Wischgeste ab", () => {
    expect(movedTooFar(start, 260, 300)).toBe(true);
    expect(movedTooFar(start, 203, 302)).toBe(false);
  });

  it("ohne Startpunkt nie zu weit", () => {
    expect(movedTooFar(null, 0, 0)).toBe(false);
  });

  it("rechnet den Abstand zweidimensional", () => {
    // 8/8 px ~ 11,3 px — über der Toleranz, obwohl jede Achse darunter liegt.
    expect(movedTooFar(start, 208, 308)).toBe(true);
  });
});
