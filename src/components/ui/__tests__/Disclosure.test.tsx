import { describe, expect, it } from "vitest";
import { render as rtlRender } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";
import { Disclosure } from "../Disclosure";

const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));

function panel(container: HTMLElement): HTMLElement {
  return container.querySelector(".fp-disclosure") as HTMLElement;
}

describe("Disclosure", () => {
  it("nimmt den zugeklappten Inhalt aus dem Accessibility-Tree", () => {
    const { container } = render(
      <Disclosure open={false}>
        <button type="button">Ein Knopf</button>
      </Disclosure>,
    );
    // `grid-template-rows: 0fr` blendet nur visuell aus: ohne inert/aria-hidden
    // liest der Screenreader den Text trotzdem, und der Link bleibt fokussierbar.
    expect(panel(container)).toHaveAttribute("inert");
    expect(panel(container)).toHaveAttribute("aria-hidden", "true");
  });

  it("gibt den Inhalt beim Aufklappen frei", () => {
    const { container } = render(
      <Disclosure open>
        <button type="button">Ein Knopf</button>
      </Disclosure>,
    );
    expect(panel(container)).not.toHaveAttribute("inert");
    expect(panel(container)).not.toHaveAttribute("aria-hidden");
    expect(panel(container)).toHaveAttribute("data-open", "true");
  });
});
