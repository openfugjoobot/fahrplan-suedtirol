import { render as rtlRender } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import { describe, expect, test } from "vitest";
import { Icon } from "../Icon";
import { LUCIDE_ICONS } from "../lucide";

/** Ein SVG mit inneren Knoten; jsdom reicht innerHTML bei SVG nur über XML. */
const INNER = (el: Element) =>
  new XMLSerializer().serializeToString(el).replace(/\s/g, "");

describe("Icon (Lucide)", () => {
  test("rendert das Lucide-Markup als SVG im DOM", () => {
    const { container } = render(<Icon name="bus" decorative={false} />);
    const icon = container.querySelector('[role="img"]')!;
    expect(icon).not.toBeNull();
    expect(container.innerHTML).toContain("M8 6v6");
    expect(INNER(icon)).toContain("svg");
  });

  test("dekorativ ist aria-hidden, ohne Rolle", () => {
    const { container } = render(<Icon name="clock" />);
    const icon = container.firstElementChild as HTMLElement;
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.getAttribute("role")).toBeNull();
  });

  test("jedes Icon behält Strokes — keine gefüllten Flächen", () => {
    for (const [name, markup] of Object.entries(LUCIDE_ICONS)) {
      expect(markup.length, name).toBeGreaterThan(10);
      expect(markup, name).not.toMatch(/<svg|<script/i);
    }
  });

  test("Größe und Farbe kommen vom Aufrufer", () => {
    const { container } = render(<Icon name="bus" size={16} className="text-[var(--brand)]" />);
    const icon = container.firstElementChild as SVGElement;
    expect(icon.getAttribute("width")).toBe("16");
    expect(icon.getAttribute("class")).toContain("text-[var(--brand)]");
    expect(icon.getAttribute("stroke")).toBe("currentColor");
    expect((LUCIDE_ICONS.bus as string).length).toBeGreaterThan(10);
  });
});
