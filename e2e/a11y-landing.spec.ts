import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/*
  Bewegung aus: Die Audits messen Farben, nicht Animationsphasen.

  Ohne das erwischt axe regelmaessig einen Text mitten in einer Einblendung
  (`fp-status-swap`, 260 ms) und meldet einen Kontrast von 2,24:1 — gemessen
  wird dann die halbtransparente Mischung, nicht die Endfarbe. Das CSS kennt
  „Bewegung reduzieren" laengst (`prefers-reduced-motion`), hier wird es fuer
  den Lauf gesetzt. Nebeneffekt: der Pfad wird gleich mitgeprueft.
*/
test.use({ reducedMotion: "reduce" });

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
