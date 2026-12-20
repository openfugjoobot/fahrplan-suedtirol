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

  test("Markenfarbe bleibt auf Flaeche und Canvas lesbar", () => {
    const hell = css.slice(0, css.indexOf('[data-theme="dark"]'));
    const dunkel = css.slice(css.indexOf('[data-theme="dark"]'));
    const wert = (block: string, name: string) =>
      new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(block)?.[1] ?? "";
    const leuchtdichte = (hex: string) => {
      const kanaele = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * kanaele[0] + 0.7152 * kanaele[1] + 0.0722 * kanaele[2];
    };
    const kontrast = (a: string, b: string) => {
      const [hoch, tief] = [leuchtdichte(a), leuchtdichte(b)].sort((x, y) => y - x);
      return (hoch + 0.05) / (tief + 0.05);
    };
    for (const [name, block] of [["hell", hell], ["dunkel", dunkel]] as const) {
      const brand = wert(block, "--brand");
      const surface = wert(block, "--surface");
      const canvas = wert(block, "--canvas");
      expect(brand, `${name}: --brand fehlt`).not.toBe("");
      expect(kontrast(brand, surface), `${name}: --brand auf --surface`).toBeGreaterThanOrEqual(4.5);
      expect(kontrast(brand, canvas), `${name}: --brand auf --canvas`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
