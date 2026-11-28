import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

test("Bozen nach Meran liefert Verbindungen und ein Detail", async ({ page }) => {
  await page.goto(APP_PATH);

  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.locator("[role=option]").first().click();

  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.locator("[role=option]").first().click();

  // Die Suche startet automatisch, sobald Start und Ziel gesetzt sind.
  const rows = page.getByTestId("connection-row");
  await expect(rows.first()).toBeVisible({ timeout: 45_000 });

  await rows.first().click();
  await expect(page.getByRole("dialog", { name: /verbindungsdetails/i }).first()).toBeVisible();
});
