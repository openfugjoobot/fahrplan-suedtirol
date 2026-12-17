import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

const FAVS = [
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,6,7" },
  { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,6,7" },
];

async function umschalten(page: Page, ziel: "Schnellwahl" | "Suchmaske") {
  await page.getByRole("button", { name: "Einstellungen" }).click();
  await page.getByRole("menuitem", { name: "Suche" }).click();
  await page.getByRole("menuitemradio", { name: ziel }).click();
}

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

  test("Wechsel zur Schnellwahl setzt die laufende Suche zurueck", async ({ page }) => {
    await page.goto(APP_PATH);
    const boxes = page.locator("input[role=combobox]");

    await boxes.first().click();
    await boxes.first().fill("Boz");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    const zeilen = page.getByTestId("connection-row");
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });

    await umschalten(page, "Schnellwahl");
    const ring = page.getByTestId("ring-search");
    await expect(ring).toBeVisible();
    // Suche und Ergebnis sind geschlossen, die Schnellwahl steht ohne Kette da.
    await expect(zeilen.first()).toBeHidden();
    await expect(ring.locator("[data-chain]")).toHaveCount(0);

    // Auch die Felder der Maske sind geleert.
    await umschalten(page, "Suchmaske");
    await expect(boxes.first()).toHaveValue("");
    await expect(boxes.nth(1)).toHaveValue("");
  });

  test("Wechsel zur Suchmaske laesst das Ergebnis der Schnellwahl stehen", async ({ page }) => {
    await page.addInitScript((favorites) => {
      try {
        localStorage.setItem("sta-mbk:favorites", JSON.stringify(favorites));
        localStorage.setItem("sta-mbk:search-mode", "ring");
      } catch {
        /* privater Modus */
      }
    }, FAVS);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const ring = page.getByTestId("ring-search");
    await expect(ring).toBeVisible();
    await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
    await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();

    const zeilen = page.getByTestId("connection-row");
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });

    await umschalten(page, "Suchmaske");
    await expect(page.locator("form[data-search-form]")).toBeVisible();
    await expect(zeilen.first()).toBeVisible();
    const boxes = page.locator("input[role=combobox]");
    await expect(boxes.first()).toHaveValue(/Bahnhof Bozen/);
    await expect(boxes.nth(1)).toHaveValue(/Bahnhof Meran/);
  });
});
