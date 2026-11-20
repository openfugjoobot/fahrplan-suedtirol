import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(__dirname, "../tokens.css"), "utf8");

describe("design tokens", () => {
  test.each([
    ["--brand", "#0D7AAC"],
    ["--brand-strong", "#005980"],
    ["--ink", "#0F1C22"],
    ["--ink-muted", "#54616A"],
    ["--line", "#E3E8EA"],
    ["--surface", "#FFFFFF"],
    ["--delay", "#9A5B00"],
    ["--ok", "#1D7A4C"],
  ])("%s hat den spezifizierten Wert", (name: string, value: string) => {
    expect(css).toContain(`${name}: ${value};`);
  });

  test("definiert Flächenradius, Sheet-Radius und Schatten", () => {
    expect(css).toContain("--radius-field: 12px;");
    expect(css).toContain("--radius-sheet: 18px;");
    expect(css).toContain("--shadow-sheet:");
  });
});
