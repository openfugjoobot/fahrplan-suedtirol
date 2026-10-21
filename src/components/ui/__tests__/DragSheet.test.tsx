import { describe, expect, test, vi } from "vitest";
import { render } from "@testing-library/react";
import { DragSheet, SHEET_SNAP } from "@/components/ui/DragSheet";

describe("DragSheet", () => {
  test("drei feste Stufen sind definiert", () => {
    expect(Object.keys(SHEET_SNAP)).toEqual(["peek", "half", "full"]);
    expect(SHEET_SNAP.peek).toBeLessThan(SHEET_SNAP.half);
    expect(SHEET_SNAP.half).toBeLessThan(SHEET_SNAP.full);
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
