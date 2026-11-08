import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

describe("Palette-Wächter", () => {
  /*
    `palette.generated.ts` ist die maschinell erzeugte Bruecke von
    `tokens.css` zu Hex, weil MapLibre in WebGL malt und keine
    CSS-Variablen kennt. Weicht sie von den Tokens ab, laufen Karte und UI
    mit verschiedenen Farben — genau das ist passiert, als der Kontrast-Fix
    `--line-replacement` geaendert hat und die generierte Datei stehen blieb.

    `pretypecheck` hat das bisher still repariert, deshalb ist der Drift
    unbemerkt bis nach `master` gekommen. Dieser Test schlaegt laut fehl.
  */
  test("palette.generated.ts passt zu den Tokens", () => {
    const root = join(__dirname, "../../..");
    let output = "";
    let failed = false;
    try {
      output = execFileSync("node", ["scripts/gen-map-palette.mjs", "--check"], {
        cwd: root,
        encoding: "utf8",
      });
    } catch (error) {
      failed = true;
      const result = error as { stdout?: string; stderr?: string };
      output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
    }

    expect(failed, `Palette veraltet — \`npm run gen:map-palette\` ausfuehren.\n${output}`)
      .toBe(false);
  });
});
