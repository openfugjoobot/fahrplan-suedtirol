import { describe, expect, test, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { DragSheet, SHEET_SNAP, nearestForTest } from "@/components/ui/DragSheet";

describe("DragSheet", () => {
  test("rastet auf den nächsten Punkt", () => {
    expect(nearestForTest(0.3)).toBe("peek");
    expect(nearestForTest(0.5)).toBe("half");
    expect(nearestForTest(0.95)).toBe("full");
  });
  test("drei Rastpunkte definiert", () => {
    expect(Object.keys(SHEET_SNAP)).toEqual(["peek", "half", "full"]);
  });
});
