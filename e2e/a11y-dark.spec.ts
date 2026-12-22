import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { APP_PATH, appUrl } from "./helpers/app";

/**
 * Barrierefreiheit im DUNKELMODUS. Der helle Zustand wird in `a11y.spec.ts`
 * geprueft; hier laeuft dieselbe Pruefung mit dunkler Geraetewahl, damit
 * „lesbar" belegt ist und nicht nur behauptet. Farbkontraste sind das Ziel —
 * deshalb wird bewusst NICHT nach Farbe gefiltert, sondern alles gemeldet und
 * bei Verstoessen fehlgeschlagen.
 */
test.use({ colorScheme: "dark" });

/*
  Bewegung aus: Die Audits messen Farben, nicht Animationsphasen.

  Ohne das erwischt axe regelmaessig einen Text mitten in einer Einblendung
  (`fp-status-swap`, 260 ms) und meldet einen Kontrast von 2,24:1 — gemessen
  wird dann die halbtransparente Mischung, nicht die Endfarbe (gemeldet
  22.12. im Lauf mit beiden Projekten). Das CSS kennt „Bewegung reduzieren"
  laengst, hier wird es fuer den Lauf gesetzt.
*/
test.use({ reducedMotion: "reduce" });

const ZUSTAENDE: Array<{ name: string; url: string; meldungen?: boolean }> = [
  { name: "Start", url: APP_PATH },
  { name: "Meldungen", url: APP_PATH, meldungen: true },
  { name: "Abfahrten", url: appUrl("?stop=66000468&name=Bahnhof%20Bozen&place=Bozen&coord=11.358386%2C46.496637") },
];

for (const zustand of ZUSTAENDE) {
  test(zustand.name, async ({ page }) => {
    await page.goto(zustand.url);
    await page.waitForTimeout(5000);
    if (zustand.meldungen) {
      await page.getByRole("button", { name: /Meldungen/ }).click();
      await page.waitForTimeout(4000);
    }
    const ergebnis = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      // Begruendete Ausnahme wie im hellen Audit: Haltestellen-Marker liegen
      // in Clustern zwangslaeufig naeher als 24 px.
      .disableRules(["target-size"])
      .analyze();
    const thema = await page.evaluate(() => document.documentElement.dataset.theme);
    console.log(`${zustand.name} (Thema ${thema}): ${ergebnis.violations.length} Verstoesse`);
    for (const v of ergebnis.violations) {
      console.log(`  [${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length} Stelle(n)`);
      for (const n of v.nodes.slice(0, 3)) console.log(`      ${n.target.join(" ")}`);
    }
    expect(ergebnis.violations, JSON.stringify(ergebnis.violations.map((v) => v.id))).toEqual([]);
  });
}
