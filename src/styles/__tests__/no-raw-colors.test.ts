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
    const allowed = ["LineBadge.tsx", "DelayBadge.tsx"];

    const offenders = walk(root)
      .filter((file) => /\.(tsx?|css)$/.test(file))
      .filter((file) => !file.includes("__tests__"))
      .filter((file) => !allowed.some((name) => file.endsWith(name)))
      .filter((file) => /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(file, "utf8")));

    expect(offenders).toEqual([]);
  });
});
