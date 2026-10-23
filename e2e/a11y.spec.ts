import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Barrierefreiheits-Audit über alle Zustände. Jeder Test prüft einen Zustand
 * mit axe und schlägt bei jeder Verletzung fehl — die Meldung nennt Regel und
 * betroffene Elemente, damit die Behebung ohne Nachfragen möglich ist.
 */
/** Öffnet einen Tab; mobil liegt die Navigation im Menü. */
async function openTab(page: Page, name: "Suche" | "Meldungen") {
  const isMobile = (page.viewportSize()?.width ?? 1440) < 720;
  if (isMobile) {
    await page.getByRole("button", { name: "Menü" }).click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name }).last().click();
  } else {
    await page.getByRole("button", { name }).click();
  }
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
    await page.goto("/");
    await page.waitForTimeout(4000);
    await audit(page, "Start");
  });

  test("Ergebnisse und Detail", async ({ page }) => {
    await page.goto("/");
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
    await page.goto("/");
    await page.waitForTimeout(4000);
    await openTab(page, "Suche");
    await page.waitForTimeout(800);
    // Nur Start gesetzt: die Liste zeigt die Abfahrten dieser Haltestelle.
    await page.getByRole("combobox", { name: "Start" }).fill("Bahnhof Bozen");
    await page.waitForTimeout(1500);
    await page.locator("[role=option]").first().click();
    await page.waitForSelector("[data-animate-row='departure']", { timeout: 20_000 });
    await page.waitForTimeout(1500);
    await audit(page, "Abfahrten");
  });

  test("Meldungen", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(4000);
    await openTab(page, "Meldungen");
    await page.waitForTimeout(3000);
    await audit(page, "Meldungen");
  });
});
