import { describe, expect, it } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";
import { DurationText } from "../DurationText";

const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));

describe("DurationText", () => {
  it("zeigt kompakt und liest ausgeschrieben vor", () => {
    const { container } = render(<DurationText value="01:41" />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveTextContent("1:41 h");
    expect(wrapper).toHaveTextContent("1 Stunde 41 Minuten");
    // Der sichtbare Teil ist aus dem Accessibility-Tree genommen.
    expect(screen.getByText("1:41 h")).toHaveAttribute("aria-hidden", "true");
  });

  it("nutzt die Einzahl bei genau einer Stunde und einer Minute", () => {
    render(<DurationText value={61} />);
    expect(screen.getByText("1 Stunde 1 Minute")).toBeInTheDocument();
  });

  it("sagt unter einer Stunde nur Minuten", () => {
    render(<DurationText value={38} />);
    expect(screen.getByText("38 Minuten")).toBeInTheDocument();
  });
});
