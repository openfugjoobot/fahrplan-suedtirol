import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { EfaRichText } from "../EfaRichText";
import { testHtml } from "@/test/sanitized";

/**
 * Der Baustein ist die einzige Stelle mit `dangerouslySetInnerHTML` für
 * EFA-Text. Der Test hält fest, was daran hängen muss: die Gestaltung der
 * erlaubten Tags und das echte Zuklappen beim Kürzen.
 */
describe("EfaRichText", () => {
  it("renders the sanitized markup and styles list and links", () => {
    const { container } = render(
      <EfaRichText html={testHtml('<p>Umleitung</p><ul><li>Halt A</li></ul><a href="#">mehr</a>')} />,
    );
    const block = container.firstElementChild!;
    expect(block).toHaveTextContent("Umleitung");
    expect(block.querySelector("li")).not.toBeNull();
    // Aufzaehlung muss als Liste erkennbar sein, nicht als Fliesstext.
    expect(block.className).toContain("[&_li]:list-disc");
    expect(block.className).toContain("[&_a]:text-[var(--brand)]");
  });

  it("uses the list spacing of the size, not of the caller", () => {
    const { container: klein } = render(<EfaRichText html={testHtml("<p>x</p>")} />);
    const { container: gross } = render(<EfaRichText html={testHtml("<p>x</p>")} size="sm" tone="ink" />);
    expect(klein.firstElementChild!.className).toContain("[&_li]:ml-4");
    expect(gross.firstElementChild!.className).toContain("[&_li]:ml-5");
    expect(gross.firstElementChild!.className).toContain("text-[var(--ink)]");
  });

  it("really hides the rest while clamped, not only visually", () => {
    const { container, rerender } = render(
      <EfaRichText html={testHtml("<p>lang</p>")} clamp={3} clamped={false} />,
    );
    const zu = container.firstElementChild!;
    expect(zu.className).toContain("line-clamp-3");
    // `line-clamp` kuerzt nur optisch — ohne inert bliebe der Text vorlesbar.
    expect(zu).toHaveAttribute("inert");
    expect(zu).toHaveAttribute("aria-hidden", "true");

    rerender(<EfaRichText html={testHtml("<p>lang</p>")} clamp={3} clamped />);
    const offen = container.firstElementChild!;
    expect(offen.className).not.toContain("line-clamp-3");
    expect(offen).not.toHaveAttribute("inert");
    expect(offen).not.toHaveAttribute("aria-hidden");
  });

  it("does not clamp without a limit", () => {
    const { container } = render(<EfaRichText html={testHtml("<p>kurz</p>")} clamped={false} />);
    expect(container.firstElementChild).not.toHaveAttribute("inert");
  });
});
