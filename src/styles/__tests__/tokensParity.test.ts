import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `shared/design/tokens.json` gegen `src/styles/tokens.css`.
 *
 * Die JSON ist die gemeinsame Quelle für Web, Android und iOS (siehe
 * `shared/README.md`); solange es keinen Generator gibt, wird sie von Hand
 * nachgezogen. Ohne Wächter heißt „von Hand" irgendwann „teilweise": eine neue
 * Variable oder ein geänderter Kontrast-Fix steht dann in der CSS und nicht in
 * der JSON, und die native App baut ein anderes Bild als das Web.
 *
 * Aufbau der JSON, wie sie angelegt ist:
 * - `light` enthält ALLE Variablen aus `:root`.
 * - `dark` enthält nur die, die `[data-theme="dark"]` tatsächlich überschreibt;
 *   der Rest erbt aus `:root`.
 */

const WURZEL = join(__dirname, "../../..");
const css = readFileSync(join(WURZEL, "src/styles/tokens.css"), "utf8");

interface Tokens {
  light: Record<string, string>;
  dark: Record<string, string>;
}

const tokens = JSON.parse(readFileSync(join(WURZEL, "shared/design/tokens.json"), "utf8")) as Tokens;

/** Variablen eines CSS-Blocks (`:root` bzw. `[data-theme="dark"]`). */
function variablen(block: string): Record<string, string> {
  const werte: Record<string, string> = {};
  for (const treffer of block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    werte[treffer[1]] = treffer[2].trim();
  }
  return werte;
}

const dunkelStart = css.indexOf('[data-theme="dark"]');
const hellBlock = css.slice(0, dunkelStart);
const dunkelBlock = css.slice(dunkelStart);

const hellCss = variablen(hellBlock);
const dunkelCss = variablen(dunkelBlock);

describe("Design-Tokens: gemeinsame Quelle und CSS", () => {
  it("hat in `light` jede Variable aus `:root` — und keine erfundene", () => {
    expect(Object.keys(tokens.light).sort()).toEqual(Object.keys(hellCss).sort());
  });

  it("stimmt in `light` bei jedem Wert mit `:root` überein", () => {
    for (const [name, wert] of Object.entries(hellCss)) {
      expect(tokens.light[name], `--${name}`).toBe(wert);
    }
  });

  it("nennt in `dark` genau die Variablen, die der Dunkelmodus überschreibt", () => {
    /*
      Der Dunkelmodus erbt alles andere aus `:root`. Steht hier eine Variable,
      die im CSS nicht überschrieben wird, behauptet die JSON einen
      Unterschied, den es nicht gibt.
    */
    expect(Object.keys(tokens.dark).sort()).toEqual(Object.keys(dunkelCss).sort());
  });

  it("stimmt in `dark` bei jedem Wert mit dem Dunkelmodus überein", () => {
    for (const [name, wert] of Object.entries(dunkelCss)) {
      expect(tokens.dark[name], `--${name}`).toBe(wert);
    }
  });

  it("überdeckt in `dark` nur Variablen, die es in `light` gibt", () => {
    // Sonst zeigt die native App im Dunkelmodus eine Variable, die im Hellen
    // gar nicht existiert — und damit einen zufälligen Rückfallwert.
    const unbekannt = Object.keys(tokens.dark).filter((name) => !(name in tokens.light));
    expect(unbekannt).toEqual([]);
  });

  it("hat in `dark` nicht mehr Variablen als `light`", () => {
    expect(Object.keys(tokens.dark).length).toBeLessThanOrEqual(Object.keys(tokens.light).length);
  });
});
