import { describe, expect, it } from "vitest";
import { LONG_PRESS_MS, isLongPress, movedTooFar } from "../longPress";

/**
 * Ein Kartenpunkt entsteht nur nach bewusstem Halten — sonst löst jeder Tipp
 * einen Punkt aus (Wunsch 12.11.).
 */
describe("Long-Press", () => {
  const start = { startedAt: 1000, x: 200, y: 300 };

  it("löst nach 500 ms aus", () => {
    expect(LONG_PRESS_MS).toBe(500);
    expect(isLongPress(start, 1500, 200, 300)).toBe(true);
    expect(isLongPress(start, 1501, 200, 300)).toBe(true);
  });

  it("löst vor 500 ms nicht aus", () => {
    expect(isLongPress(start, 1400, 200, 300)).toBe(false);
    expect(isLongPress(start, 1499, 200, 300)).toBe(false);
  });

  it("toleriert leichtes Zittern", () => {
    expect(isLongPress(start, 1600, 205, 304)).toBe(true);
  });

  it("bricht bei einer Wischgeste ab", () => {
    expect(isLongPress(start, 1600, 260, 300)).toBe(false);
    expect(movedTooFar(start, 260, 300)).toBe(true);
    expect(movedTooFar(start, 203, 302)).toBe(false);
  });

  it("ohne Startpunkt nie aus", () => {
    expect(isLongPress(null, 9999, 0, 0)).toBe(false);
    expect(movedTooFar(null, 0, 0)).toBe(false);
  });

  it("rechnet den Abstand zweidimensional", () => {
    // 8/8 px ~ 11,3 px — über der Toleranz, obwohl jede Achse darunter liegt.
    expect(movedTooFar(start, 208, 308)).toBe(true);
  });
});
