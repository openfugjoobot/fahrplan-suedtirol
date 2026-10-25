import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import userEvent from "@testing-library/user-event";
import { FilterSheet, DEFAULT_FILTERS, activeFilterCount } from "../FilterSheet";

describe("FilterSheet", () => {
  it("applies a chosen route type", async () => {
    const onApply = vi.fn();
    render(<FilterSheet initial={DEFAULT_FILTERS} onApply={onApply} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "kurze Wege" }));
    await userEvent.click(screen.getByRole("button", { name: "Anwenden" }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ routeType: "leastwalking" }));
  });

  it("resets to defaults", async () => {
    render(<FilterSheet initial={{ ...DEFAULT_FILTERS, routeType: "direct" }} onApply={vi.fn()} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: /zurücksetzen/i }));
    expect(screen.getByRole("button", { name: "schnell" })).toHaveClass("bg-[var(--brand)]");
  });

  it("counts active filters", () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    // `walkingSpeed` zählt nicht mehr: `changeSpeed` hat in keinem Test gewirkt.
    expect(activeFilterCount({ ...DEFAULT_FILTERS, noStairs: true, longDistance: true })).toBe(2);
  });

  /*
    Die entfernten Filter werden gegen EFA geprüft begründet: Verkehrsmittel
    steht in der Hauptmaske, `changeSpeed` zeigte keinen Unterschied,
    `bikeTakeAlong` ist kein gültiger Optionsname (EFA kennt nur `bike`).
  */
  it("bietet die wirkungslosen Filter nicht mehr an", () => {
    render(<FilterSheet initial={DEFAULT_FILTERS} onApply={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByText("Verkehrsmittel")).toBeNull();
    expect(screen.queryByText("Fußweg-Geschwindigkeit")).toBeNull();
    expect(screen.queryByText(/Fahrradmitnahme/)).toBeNull();
    // Was wirkt, bleibt:
    expect(screen.getByText("Verbindungsart")).toBeInTheDocument();
    expect(screen.getByText("Umstiege")).toBeInTheDocument();
    expect(screen.getByText("Barrierefreiheit")).toBeInTheDocument();
    expect(screen.getByText(/Fernverkehr/)).toBeInTheDocument();
  });
});
