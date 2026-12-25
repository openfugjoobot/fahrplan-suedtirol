import { describe, it, expect } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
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

  /*
    Unterlinien wie "135.1" (Citybus Eppan) oder "355.3" gehoeren vollstaendig
    ins Badge; vorher blieb nur "135" stehen.
  */
  it("zeigt die Unterlinie hinter dem Punkt vollstaendig", () => {
    const { container } = render(<LineBadge line="135.1" product="Citybus" mot="6" icon />);
    expect(container.querySelector("span.h-6")).toHaveTextContent("135.1");
  });

  /*
    Vinschgaubahn, Linie 250: `symbol` traegt dort die
    Liniennummer, die Gattung steht in `trainType`. Das Badge zeigte deshalb
    "250 7038" statt "R 7038".
  */
  it("setzt die Gattung vor die Zugnummer, nicht die Liniennummer", () => {
    const { container } = render(
      <LineBadge line="7038" product="Regionalzug" symbol="R" mot="0" icon />,
    );
    expect(container.querySelector("span.h-6")).toHaveTextContent("R7038");
  });

  it("druckt eine numerische Linie nicht als Gattung", () => {
    const { container } = render(
      <LineBadge line="7038" product="Regionalzug" symbol="250" mot="0" icon />,
    );
    const badge = container.querySelector("span.h-6");
    expect(badge).toHaveTextContent("R7038");
    expect(badge).not.toHaveTextContent("250");
  });

  it("sagt neben sichtbarem „Fußweg“ nicht noch einmal „Fußweg“", () => {
    const { container } = render(
      <LineBadge line="" product="Fußweg" modeType="99" durationMin={3} icon spoken="none" />,
    );
    expect(container.querySelector('[role="img"]')).toBeNull();
    // Das Badge steht nur noch sichtbar da ("3′"), der Begleittext sagt den Rest.
    expect(container.querySelector("span.h-6")).toHaveTextContent("3′");
    expect(container.querySelector(".inline-flex")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("liest bei spoken=duration nur die Minuten vor", () => {
    render(<LineBadge line="" product="Fußweg" modeType="99" durationMin={9} spoken="duration" />);
    const badge = screen.getByRole("img", { name: "9 Minuten" });
    expect(badge).toHaveTextContent("9′");
  });

  it("benutzt die Einzahl bei einer Minute", () => {
    render(<LineBadge line="" product="Fußweg" modeType="99" durationMin={1} spoken="duration" />);
    expect(screen.getByRole("img", { name: "1 Minute" })).toBeInTheDocument();
  });
});
