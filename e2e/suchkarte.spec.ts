import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Die beiden Suchkarten (Maske und Schnellwahl-Ring) und ihr Verhalten beim
 * Aufklappen von Uhrzeit/Filtern.
 *
 * - Doppelklick auf eine LEERE Stelle wechselt die Karte (Wunsch 17.12.).
 * - Uhrzeit oder Filter offen: die Sheets unten treten ganz weg, damit die
 *   Karte den Platz hat. Beim Zuklappen kommen sie zurueck.
 */
test.describe("Suchkarte", () => {
  test("Doppelklick auf die leere Flaeche wechselt Maske und Schnellwahl", async ({
    page,
  }, testInfo) => {
    /*
      Nur auf dem Telefon: am Desktop stehen beide Karten nebeneinander bzw.
      die Karte ist immer offen — dort gibt es nichts zu wechseln.
    */
    test.skip(testInfo.project.name !== "mobile", "Wechsel gibt es nur auf dem Telefon");
    await page.goto(APP_PATH);
    await page.waitForTimeout(3000);

    const maske = page.locator("form[data-search-form]");
    await expect(maske).toBeVisible();
    // 6/6 liegt im Rand der Karte (p-3), nicht in einem Feld.
    await maske.dblclick({ position: { x: 6, y: 6 } });
    await expect(page.getByTestId("ring-search")).toBeVisible();

    await page.getByTestId("ring-search").dblclick({ position: { x: 6, y: 6 } });
    await expect(page.locator("form[data-search-form]")).toBeVisible();
  });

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
