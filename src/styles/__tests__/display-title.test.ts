import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/**
 * Wächter für die Displayschrift.
 *
 * `font-[family-name:var(--font-display)]` stand bis Dezember in jeder Fläche
 * einzeln — mit jeweils anderer Sperrung und anderem Zeilenabstand, obwohl App
 * und Landing dieselbe Stimme sprechen sollen. Familie, Sperrung und
 * Zeilenabstand stehen jetzt in `.fp-display` / `.fp-display-title`
 * (`globals.css`); ohne diesen Test wäre die nächste Kopie nur eine Frage der
 * Zeit — und niemand merkte, dass die Werte wieder auseinanderlaufen.
 */
const WURZEL = join(__dirname, "../../..");
const GLOBALS = join(WURZEL, "src/app/globals.css");

describe("Displayschrift", () => {
  test("keine Familie ad hoc in Komponenten oder Seiten", () => {
    const root = join(WURZEL, "src");
    /*
      `globals.css` ist der Ort, an dem die Klasse definiert wird — dort darf
      der alte Ausdruck in der Begruendung stehen.
    */
    const allowed = [GLOBALS];

    const offenders = [...walk(join(root, "components")), ...walk(join(root, "app"))]
      .filter((file) => /\.(tsx?|css)$/.test(file))
      .filter((file) => !file.includes("__tests__"))
      .filter((file) => !allowed.includes(file))
      .filter((file) => readFileSync(file, "utf8").includes("family-name:var(--font-display)"));

    expect(offenders).toEqual([]);
  });

  test("definiert die beiden Klassen genau einmal", () => {
    const css = readFileSync(GLOBALS, "utf8");
    expect(css.match(/\.fp-display\s*\{/g)).toHaveLength(1);
    expect(css.match(/\.fp-display-title\s*\{/g)).toHaveLength(1);
  });

  test("nimmt Sperrung und Zeilenabstand aus den Tokens", () => {
    const css = readFileSync(GLOBALS, "utf8");
    const block = css.slice(css.indexOf(".fp-display-title"));
    expect(block).toContain("letter-spacing: var(--tracking-display);");
    expect(block).toContain("line-height: var(--leading-display);");
  });
});
