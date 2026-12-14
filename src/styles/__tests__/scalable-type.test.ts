import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * Die eingestellte Schriftgroesse (`data-text-size` am <html>) skaliert nur,
 * was in rem steht. Ein px-Wert bleibt stehen.
 *
 * Die 404-Seite wendet die gespeicherte Stufe zwar an (`applyStoredTextSize`),
 * ihr Text stand aber in px — die Stufe hatte dort keine Wirkung (Review
 * 14.12.). Sie rendert im Browser, also greift auch kein Tailwind-Bundle.
 */
describe("skalierbare Schrift", () => {
  const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");

  test("die 404-Seite nutzt rem statt px", () => {
    for (const selektor of [
      "fp-notfound__code",
      "fp-notfound__title",
      "fp-notfound__text",
      "fp-notfound__action",
    ]) {
      const block = new RegExp(`\\.${selektor}\\s*\\{([^}]*)\\}`).exec(css);
      expect(block, `${selektor} fehlt in globals.css`).not.toBeNull();
      const font = /font-size:\s*([^;]+);/.exec(block![1]);
      expect(font, `${selektor} ohne font-size`).not.toBeNull();
      expect(font![1].trim(), `${selektor} in px`).not.toMatch(/\d+px/);
    }
  });
});
