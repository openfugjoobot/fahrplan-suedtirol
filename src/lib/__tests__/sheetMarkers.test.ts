import { describe, expect, test } from "vitest";
import {
  DRAG_HANDLE_TESTID,
  DRAG_SHEET_TESTID,
  MAP_OVERLAY,
  SEL,
  SHEET_BODY,
  SHEET_HEAD,
  SHEET_LIFT,
  SHEET_ROW,
} from "@/lib/sheetMarkers";

/**
 * Die Marker sind ein Vertrag mit DragSheet, Karte und Playwright. Diese Tests
 * halten sowohl die Namen als auch die Ableitung der Selektoren fest — wer hier
 * etwas umbenennt, sieht sofort, was sonst still bricht.
 */
describe("sheetMarkers", () => {
  test("Namen bleiben wie dokumentiert", () => {
    expect(SHEET_HEAD).toBe("data-sheet-head");
    expect(SHEET_LIFT).toBe("data-sheet-lift");
    expect(SHEET_ROW).toBe("data-sheet-row");
    expect(SHEET_BODY).toBe("data-sheet-body");
    expect(MAP_OVERLAY).toBe("data-map-overlay");
    expect(DRAG_SHEET_TESTID).toBe("drag-sheet");
    expect(DRAG_HANDLE_TESTID).toBe("drag-handle");
  });

  test("Selektoren leiten sich aus den Namen ab", () => {
    expect(SEL.sheetHead).toBe("[data-sheet-head]");
    expect(SEL.sheetRow).toBe("[data-sheet-row]");
    expect(SEL.sheetLift).toBe("[data-sheet-lift]");
    expect(SEL.sheetBody).toBe("[data-sheet-body]");
    expect(SEL.mapOverlay).toBe("[data-map-overlay]");
    expect(SEL.dragSheet).toBe("[data-testid='drag-sheet']");
    expect(SEL.dragHandle).toBe("[data-testid='drag-handle']");
  });
});
