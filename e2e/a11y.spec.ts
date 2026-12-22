import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { APP_PATH, mockStopSuggestions } from "./helpers/app";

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
 * Barrierefreiheits-Audit über alle Zustände. Jeder Test prüft einen Zustand
 * mit axe und schlägt bei jeder Verletzung fehl — die Meldung nennt Regel und
 * betroffene Elemente, damit die Behebung ohne Nachfragen möglich ist.
 */
/** Meldungen liegen als Sheet über der Suchansicht; der Eintrag steht in der Kopfzeile. */
async function openMessages(page: Page) {
  await page.getByRole("button", { name: "Meldungen" }).click();
}

async function audit(page: Page, state: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    // Begründete Ausnahme: Haltestellen-Marker liegen in dichten Clustern
    // zwangsläufig näher als 24 px. Dieselbe Auswahl ist über Autocomplete,
    // Favoriten und das Popover erreichbar — die Markerziele sind redundant,
    // nicht exklusiv. Wird separat nachgezogen (Backlog).
    .disableRules(["target-size"])
    .analyze();

  const summary = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 3).map((node) => node.target.join(" ")),
  }));

  expect(summary, `${state}: ${JSON.stringify(summary, null, 2)}`).toEqual([]);
}

test.describe("Barrierefreiheit", () => {
  test("Start", async ({ page }) => {
    await page.goto(APP_PATH);
    await page.waitForTimeout(4000);
    await audit(page, "Start");
  });

  test("Ergebnisse und Detail", async ({ page }) => {
    await mockStopSuggestions(page);
    await page.goto(APP_PATH);
    await page.waitForTimeout(4000);

    await page.getByRole("combobox", { name: "Start" }).fill("Bahnhof Bozen");
    await page.waitForTimeout(1500);
    await page.locator("[role=option]").first().click();
    await page.waitForTimeout(800);
    await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
    await page.waitForTimeout(1600);
    await page.locator("[role=option]").first().click();
    // Die Suche startet automatisch, sobald Start und Ziel gesetzt sind.
    await expect(page.locator("[data-testid=connection-row]").first()).toBeVisible({ timeout: 45_000 });

    await audit(page, "Ergebnisse");

    await page.locator("[data-testid=connection-row]").first().click();
    await page.waitForTimeout(2000);
    await audit(page, "Detail");
  });

  test("Abfahrten", async ({ page }) => {
    await page.goto(APP_PATH);
    await page.waitForTimeout(4000);
    await page.waitForTimeout(800);
    // Nur Start gesetzt: die Liste zeigt die Abfahrten dieser Haltestelle.
    await page.getByRole("combobox", { name: "Start" }).fill("Bahnhof Bozen");
    await page.waitForTimeout(1500);
    await page.locator("[role=option]").first().click();
    // `button`: die Platzhalter der Ladeliste tragen dasselbe Merkmal auf einem
    // div — ein Audit darauf pruefte eine leere Huelle.
    await page.waitForSelector("button[data-animate-row='departure']", { timeout: 20_000 });
    await page.waitForTimeout(1500);
    await audit(page, "Abfahrten");
  });

  test("Meldungen", async ({ page }) => {
    await page.goto(APP_PATH);
    await page.waitForTimeout(4000);
    await openMessages(page);
    await page.waitForTimeout(3000);
    await audit(page, "Meldungen");
  });
});
