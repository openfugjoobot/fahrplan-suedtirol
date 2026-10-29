import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

describe("Design-Wächter", () => {
  test("keine Roh-Hex-Farben in UI-Komponenten", () => {
    const root = join(__dirname, "../../components");
    /*
      `palette.generated.ts` ist die Ausnahme mit Begruendung: MapLibre malt in
      WebGL und kennt keine CSS-Variablen, die Datei ist die maschinell
      erzeugte Bruecke von tokens.css zu Hex. Sie wird nicht von Hand
      bearbeitet (Generator: `scripts/gen-map-palette.mjs`), also kann dort
      auch keine Farbe „aus Versehen" landen. Ohne diesen Eintrag muesste jede
      Kartenfarbe doppelt gepflegt werden — genau der Zustand, den der Waechter
      verhindern soll.
    */
    const allowed = ["LineBadge.tsx", "palette.generated.ts"];

    const offenders = walk(root)
      .filter((file) => /\.(tsx?|css)$/.test(file))
      .filter((file) => !file.includes("__tests__"))
      .filter((file) => !allowed.some((name) => file.endsWith(name)))
      .filter((file) => /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(file, "utf8")));

    expect(offenders).toEqual([]);
  });

  test("keine feste weisse Schrift oder Flaeche in UI-Komponenten", () => {
    /*
      Weiss ist im Dunkelmodus falsch: `--brand` ist dort HELL, und die feste
      weisse Schrift darauf war kaum lesbar (2,48:1). Der ungewaehlte
      Filter-Chip hatte sogar einen festen weissen Hintergrund mit fast
      weisser Schrift — 1,16:1, praktisch unsichtbar.
      Dafuer gibt es die Tokens `--on-line` (Schrift auf Markenflaeche) und
      `--surface` (Flaeche) — sie kippen mit dem Theme.
    */
    const root = join(__dirname, "../../components");
    const offenders = walk(root)
      .filter((file) => file.endsWith(".tsx"))
      .filter((file) => !file.includes("__tests__"))
      .filter((file) => /\btext-white\b|\bbg-white\b/.test(readFileSync(file, "utf8")));

    expect(offenders).toEqual([]);
  });
});
