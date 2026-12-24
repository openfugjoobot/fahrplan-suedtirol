import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { LandingTitle } from "../LandingTitle";

describe("LandingTitle", () => {
  test("bleibt eine Ueberschrift erster Ebene mit dem Satz aus dem Katalog", () => {
    const { container } = render(<LandingTitle text="Südtirol fährt. Du steigst einfach ein." />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Südtirol fährt. Du steigst einfach ein.",
    );
    expect(container.textContent).toBe("Südtirol fährt. Du steigst einfach ein.");
  });
});
