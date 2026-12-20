import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Barrierefreiheits-Audit der Landing Page in beiden Farbschemata.
 * Anders als in der App bleiben `target-size` und alle uebrigen Regeln aktiv:
 * die Landing muss ohne begruendete Ausnahmen sauber sein.
 */
async function audit(page: import("@playwright/test").Page, thema: string) {
  const ergebnis = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const summary = ergebnis.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 3).map((node) => node.target.join(" ")),
  }));
  expect(summary, `${thema}: ${JSON.stringify(summary, null, 2)}`).toEqual([]);
}

for (const [thema, schema] of [
  ["hell", "light"],
  ["dunkel", "dark"],
] as const) {
  test.describe(`Landing ${thema}`, () => {
    test.use({ colorScheme: schema });

    test("ohne Verstoesse", async ({ page }) => {
      await page.goto("/de/landing");
      await page.waitForTimeout(1500);
      await audit(page, thema);
    });
  });
}
