import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Die beiden Suchkarten (Maske und Schnellwahl-Ring) und ihr Verhalten beim
 * Aufklappen von Uhrzeit/Filtern.
 *
 * - Uhrzeit oder Filter offen: die Sheets unten treten ganz weg, damit die
 *   Karte den Platz hat. Beim Zuklappen kommen sie zurueck.
 *
 * Der Wechsel per Doppelklick auf eine leere Stelle steht in den
 * Unit-Tests (`SearchSheet.test`, `RingSearch.test`) — hier ist nur die
 * echte Browser-Integration der Sheet-Ausblendung geprueft.
 */
test.describe("Suchkarte", () => {
  test("Filter offen: die Sheets unten treten weg", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Ausblenden gibt es nur auf dem Telefon");
    await page.goto(APP_PATH);
    const boxes = page.locator("input[role=combobox]");

    await boxes.first().click();
    await boxes.first().fill("Bozen Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    const zeilen = page.getByTestId("connection-row");
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });

    // Nach der Suche ist die Maske zugeklappt: erst wieder aufklappen.
    await page.locator("form[data-search-form]").click({ position: { x: 6, y: 6 } });
    const filter = page.getByRole("button", { name: /^Filter/ });
    await filter.click();

    // Filterblatt steht, Trefferliste ist weg (nicht nur klein).
    await expect(page.getByText("Verbindungsart")).toBeVisible();
    await expect(zeilen.first()).toBeHidden();

    await filter.click();
    await expect(zeilen.first()).toBeVisible();
  });
});
