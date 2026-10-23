import { describe, expect, test, vi } from "vitest";
import { render } from "@testing-library/react";
import { DragSheet } from "@/components/ui/DragSheet";
import { SHEET_SNAP } from "@/lib/sheetGeometry";

describe("DragSheet", () => {
  test("zwei feste Stufen sind definiert", () => {
    expect(Object.keys(SHEET_SNAP)).toEqual(["peek", "full"]);
    expect(SHEET_SNAP.peek).toBeLessThan(SHEET_SNAP.full);
  });

  test("Stufe kommt von außen und wird gemeldet", () => {
    const onSnapChange = vi.fn();
    render(
      <DragSheet snap="peek" onSnapChange={onSnapChange}>
        <p>Inhalt</p>
      </DragSheet>,
    );
    expect(onSnapChange).toHaveBeenCalledWith("peek");
  });
});
