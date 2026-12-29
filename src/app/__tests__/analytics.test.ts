import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import robots from "../robots";

describe("Dashboard /analytics", () => {
  it("steht in robots.txt auf disallow", () => {
    const rules = robots().rules;
    const list = Array.isArray(rules) ? rules : [rules];
    expect(list.some((rule) => JSON.stringify(rule).includes("/analytics"))).toBe(true);
  });

  it("wird nicht von der Sprach-Weiterleitung umgeleitet", () => {
    /*
      Ohne die Ausnahme im Matcher macht `/analytics` einen 307 auf
      `/de/analytics` — die Seite wäre nicht erreichbar.

      Seit Next 16 heißt die Datei `proxy.ts` (vorher `middleware.ts`), und der
      Export heißt `proxy`. Beides wird hier mitgeprüft: eine Datei mit dem
      alten Exportnamen startet nicht, und der Matcher wäre dann wirkungslos.
    */
    const source = readFileSync(join(__dirname, "../../proxy.ts"), "utf8");
    expect(source).toMatch(/api\|analytics/);
    expect(source).toContain("export function proxy(");
  });

  it("trägt noindex-Header", () => {
    const source = readFileSync(join(__dirname, "../../../next.config.ts"), "utf8");
    expect(source).toContain('source: "/analytics"');
    expect(source).toContain("noindex, nofollow");
  });

  it("erlaubt die Zieh-Geste zum Neuladen", () => {
    /*
      Die Auskunft sperrt `overscroll-behavior` in globals.css. Das Dashboard
      ist eine Leseseite; die Geste muss dort wieder greifen, sonst lädt das
      Telefon die Zahlen nie nach.
    */
    const css = readFileSync(join(__dirname, "../analytics/analytics.css"), "utf8");
    expect(css).toContain("html:has(.an-page)");
    expect(css).toContain("overscroll-behavior-y: auto");
  });
});
