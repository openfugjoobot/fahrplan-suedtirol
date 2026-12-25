import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InputField } from "../InputField";

describe("InputField", () => {
  it("markiert ein ungültiges Feld auch sichtbar", () => {
    render(<InputField aria-label="Start" value="Meran" readOnly invalid />);
    const input = screen.getByRole("textbox", { name: "Start" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    const wrapper = input.parentElement;
    expect(wrapper?.getAttribute("style") ?? "").toContain("--cancel");
  });

  it("lässt ein gültiges Feld ohne Fehlerrand", () => {
    render(<InputField aria-label="Start" value="Meran" readOnly />);
    const input = screen.getByRole("textbox", { name: "Start" });
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input.parentElement?.getAttribute("style")).toBeNull();
  });
});
