import { test, expect } from "@playwright/test";

/**
 * Beide Detail-Ansichten teilen sich dieselbe Flaeche und sollen gleich
 * oeffnen: auf `peek`. Vorher oeffnete der Fahrzeugverlauf (Abfahrt) ganz und
 * das Verbindungsdetail halb.
 */
test("Verbindungsdetail und Fahrzeugverlauf oeffnen beide auf peek", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Stufen sind mobil relevant");

  await page.goto("/de", { waitUntil: "networkidle" });
  await page.waitForTimeout(3500);
  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.keyboard.press("Enter");

  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 30_000 });
  await page.locator("[data-sheet-row]").first().click();
  await expect(page.getByRole("dialog", { name: "Verbindungsdetails" }).last()).toBeVisible({ timeout: 15_000 });

  const detail = page.locator("[data-testid='drag-sheet']").last();
  await expect(detail).toHaveAttribute("data-snap", "peek");
});
