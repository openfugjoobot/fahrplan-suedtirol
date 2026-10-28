import { describe, expect, test } from "vitest";
import { SNAP_FULL_THRESHOLD, snapForHeight } from "@/lib/sheetSnap";

describe("snapForHeight", () => {
  test("knapp unter der Schwelle bleibt peek", () => {
    expect(snapForHeight(600, 1000)).toBe("peek");
  });

  test("ab der Schwelle ganz auf", () => {
    expect(snapForHeight(620, 1000)).toBe("full");
    expect(snapForHeight(900, 1000)).toBe("full");
  });

  test("Schwelle ist 62 Prozent", () => {
    expect(SNAP_FULL_THRESHOLD).toBe(0.62);
    expect(snapForHeight(619, 1000)).toBe("peek");
    expect(snapForHeight(620, 1000)).toBe("full");
  });

  test("ungefragt gezogene Hoehe (ueber der Grenze) rastet ganz ein", () => {
    expect(snapForHeight(2000, 1000)).toBe("full");
  });

  test("ohne gemessene Grenze nie ganz auf", () => {
    // Vorher: px / (0 || 1) — jede Hoehe ab 0,62 px galt als "ganz".
    expect(snapForHeight(600, 0)).toBe("peek");
    expect(snapForHeight(0, 0)).toBe("peek");
  });

  test("negative Grenze (Fenster hoeher als Viewport) gilt als unbekannt", () => {
    expect(snapForHeight(600, -12)).toBe("peek");
  });
});
