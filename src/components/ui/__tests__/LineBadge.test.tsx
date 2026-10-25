import { describe, it, expect } from "vitest";
import { render as rtlRender } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die Tests pruefen die deutsche Fassung. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import { LineBadge } from "../LineBadge";

/**
 * Fußweg muss aussehen wie jede andere Linie: Icon davor, Badge in gleicher
 * Höhe und Mindestbreite. Vorher war es ein flacher Kasten ohne Icon.
 */
describe("LineBadge walk", () => {
  it("renders the footprints icon and the minutes in a full-size badge", () => {
    const { container } = render(
      <LineBadge line="" product="Fußweg" modeType="99" durationMin={9} icon />,
    );
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    const badge = container.querySelector('span[title^="Fußweg"]');
    expect(badge).not.toBeNull();
    expect(badge).toHaveTextContent("9′");
    // Gleiche Geometrie wie Bus/Bahn.
    expect(badge!.className).toContain("h-6");
    expect(badge!.className).toContain("min-w-[34px]");
  });

  it("omits the icon when the caller does not ask for it", () => {
    const { container } = render(<LineBadge line="" product="Fußweg" modeType="99" durationMin={4} />);
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector('span[title^="Fußweg"]')).toHaveTextContent("4′");
  });

  it("uses the same badge geometry for a bus line", () => {
    const { container } = render(<LineBadge line="150" product="Regionalbus" mot="5" icon />);
    const badge = container.querySelector("span.h-6");
    expect(badge).not.toBeNull();
    expect(badge!.className).toContain("min-w-[34px]");
  });
});
