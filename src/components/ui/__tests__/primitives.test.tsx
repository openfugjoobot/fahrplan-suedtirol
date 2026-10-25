import { describe, it, expect } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die Tests pruefen die deutsche Fassung. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import userEvent from "@testing-library/user-event";
import { InputField } from "../InputField";
import { StatusDot, PunctualityLabel } from "../StatusDot";
import { Icon } from "../Icon";

describe("InputField", () => {
  it("renders a textbox and reports invalid state", () => {
    render(<InputField placeholder="Start" invalid />);
    const input = screen.getByRole("textbox");
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("clears through the clear button", async () => {
    let cleared = false;
    render(<InputField value="Bozen" onClear={() => { cleared = true; }} onChange={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /löschen/i }));
    expect(cleared).toBe(true);
  });
});

describe("punctuality rendering", () => {
  it("never renders pünktlich for unknown data", () => {
    render(<PunctualityLabel punctuality={{ kind: "unknown" }} />);
    expect(screen.queryByText("pünktlich")).toBeNull();
    expect(screen.getByText("keine Echtzeit")).toBeInTheDocument();
  });

  it("renders the delay for known data", () => {
    render(<PunctualityLabel punctuality={{ kind: "known", delayMin: 3 }} />);
    expect(screen.getByText("+3 min")).toBeInTheDocument();
  });

  it("marks unknown state with a muted dot", () => {
    const { container } = render(<StatusDot punctuality={{ kind: "unknown" }} />);
    expect(container.firstChild).toHaveClass("bg-[var(--ink-muted)]");
  });
});

describe("Icon", () => {
  it("uses the shipped svg as background image", () => {
    const { container } = render(<Icon name="train-front" size={30} />);
    const el = container.firstChild as SVGElement;
    expect(el.tagName.toLowerCase()).toBe("svg");
    expect(el.getAttribute("width")).toBe("30");
  });
});
