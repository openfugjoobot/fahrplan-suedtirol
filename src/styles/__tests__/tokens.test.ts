import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const tokens = readFileSync(resolve(__dirname, "../tokens.css"), "utf8");

describe("design tokens", () => {
  it("defines the brand colour from the shipped bundle", () => {
    expect(tokens).toContain("--color-brand: #0d7aac");
  });
  it("defines the pill radius used by input fields", () => {
    expect(tokens).toContain("--radius-pill: 24px");
  });
  it("defines the bar shadow shared by navbar and footer", () => {
    expect(tokens).toContain("--shadow-bar:");
  });
  it("defines the bar heights from main.css", () => {
    expect(tokens).toContain("--bar-height: 52px");
    expect(tokens).toContain("--bar-height-mobile: 44px");
  });
});
