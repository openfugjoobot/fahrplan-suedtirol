import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FilterSheet, DEFAULT_FILTERS, activeFilterCount } from "../FilterSheet";

describe("FilterSheet", () => {
  it("applies a chosen route type", async () => {
    const onApply = vi.fn();
    render(<FilterSheet initial={DEFAULT_FILTERS} onApply={onApply} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "kurze Fußwege" }));
    await userEvent.click(screen.getByRole("button", { name: "Anwenden" }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ routeType: "leastwalking" }));
  });

  it("resets to defaults", async () => {
    render(<FilterSheet initial={{ ...DEFAULT_FILTERS, routeType: "direct" }} onApply={vi.fn()} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: /zurücksetzen/i }));
    expect(screen.getByRole("button", { name: "schnellste" })).toHaveClass("bg-[var(--color-brand)]");
  });

  it("counts active filters", () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, noStairs: true, walkingSpeed: "slow" })).toBe(2);
  });
});
