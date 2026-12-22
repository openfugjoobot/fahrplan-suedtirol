import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IconButton } from "../IconButton";

/**
 * Der Baustein ersetzt 20 handgestrickte Symbol-Knöpfe. Wichtig ist, dass er
 * den barrierefreien Namen erzwingt (`label` ist Pflicht) und dass die Grösse
 * die Icon-Grösse mitzieht — sonst stehen 17-px-Symbole in 24-px-Knöpfen.
 */
describe("IconButton", () => {
  it("is reachable by its label and defaults to a plain button", () => {
    render(<IconButton icon="x" label="Schliessen" />);
    const knopf = screen.getByRole("button", { name: "Schliessen" });
    expect(knopf).toHaveAttribute("type", "button");
    // Der Tooltip ist der Name, solange niemand etwas anderes sagt.
    expect(knopf).toHaveAttribute("title", "Schliessen");
  });

  it("takes a smaller tooltip than the name", () => {
    render(<IconButton icon="x" label="Meldungen schliessen" title="Schliessen" />);
    expect(screen.getByRole("button", { name: "Meldungen schliessen" })).toHaveAttribute(
      "title",
      "Schliessen",
    );
  });

  it("scales the icon with the size and lets the caller override it", () => {
    const { container: klein } = render(<IconButton icon="x" size="xs" label="a" />);
    const { container: gross } = render(<IconButton icon="x" size="lg" label="b" />);
    const { container: eigen } = render(<IconButton icon="x" size="xs" iconSize={18} label="c" />);

    const breite = (root: HTMLElement) => (root.querySelector("svg") as SVGElement).style.width;
    expect(breite(klein)).toBe("0.875rem"); // 14 px
    expect(breite(gross)).toBe("1.0625rem"); // 17 px
    expect(breite(eigen)).toBe("1.125rem"); // 18 px
  });

  it("uses a 44px touch target that shrinks on the desktop", () => {
    const { container } = render(<IconButton icon="x" size="touch" label="a" />);
    const knopf = container.firstElementChild!;
    expect(knopf.className).toContain("size-11");
    expect(knopf.className).toContain("md:size-9");
  });

  it("marks a disabled button for screen readers and for the eye", async () => {
    const onClick = vi.fn();
    render(<IconButton icon="x" label="Zurueck" disabled onClick={onClick} />);
    const knopf = screen.getByRole("button", { name: "Zurueck" });
    expect(knopf).toBeDisabled();
    expect(knopf.className).toContain("disabled:opacity-40");
    await userEvent.click(knopf);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps layout classes from the caller next to the tone", () => {
    const { container } = render(
      <IconButton icon="x" tone="danger" label="Entfernen" className="-mr-1" />,
    );
    const knopf = container.firstElementChild!;
    expect(knopf.className).toContain("-mr-1");
    expect(knopf.className).toContain("hover:text-[var(--delay)]");
  });
});
