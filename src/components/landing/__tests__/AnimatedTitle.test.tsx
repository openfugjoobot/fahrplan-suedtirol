import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { AnimatedTitle } from "../AnimatedTitle";

describe("AnimatedTitle", () => {
  test("zerlegt die Headline in Woerter, ohne den Text zu veraendern", () => {
    const { container } = render(<AnimatedTitle text="Südtirol fährt. Du weißt, wann." />);
    const woerter = [...container.querySelectorAll("[data-word]")];
    expect(woerter).toHaveLength(5);
    expect(woerter.map((w) => w.textContent)).toEqual([
      "Südtirol",
      "fährt.",
      "Du",
      "weißt,",
      "wann.",
    ]);
    // Screenreader und Suchmaschinen lesen denselben Satz wie im Katalog.
    expect(container.textContent).toBe("Südtirol fährt. Du weißt, wann.");
  });

  test("bleibt eine Ueberschrift erster Ebene", () => {
    render(<AnimatedTitle text="Südtirol fährt." />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Südtirol fährt.");
  });

  test("gibt jedem Wort seinen Platz in der Reihenfolge mit", () => {
    const { container } = render(<AnimatedTitle text="a b c" />);
    const woerter = [...container.querySelectorAll<HTMLElement>("[data-word]")];
    expect(woerter.map((w) => w.style.getPropertyValue("--i"))).toEqual(["0", "1", "2"]);
  });
});
