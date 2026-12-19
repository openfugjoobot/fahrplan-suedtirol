import { test, expect, type Locator, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Das ganze Sheet laesst sich ziehen — nicht nur die Lasche.
 *
 * Geprueft wird an einer nicht-interaktiven Stelle im Kopf des
 * Verbindungsdetails (die Zeitzeile): nach oben ziehen hebt auf `full`,
 * nach unten ziehen legt wieder `peek` ein. Ein Tipp auf dieselbe Stelle
 * hebt das Blatt dagegen nicht mehr an.
 */

async function verbindungsdetail(page: Page) {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.keyboard.press("Enter");
  const rows = page.locator("[data-sheet-row]");
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });
  await rows.first().click();

  const dialog = page.getByRole("dialog", { name: "Verbindungsdetails" }).last();
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const sheet = page.locator("[data-testid='drag-sheet']").filter({ has: dialog }).last();
  const kopf = dialog.locator("p").filter({ hasText: "–" }).first();
  await expect(kopf).toBeVisible();
  return { dialog, sheet, kopf };
}

async function ziehen(page: Page, kopf: Locator, dy: number) {
  const box = (await kopf.boundingBox())!;
  const x = box.x + Math.min(20, box.width / 4);
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy, { steps: 16 });
  await page.mouse.up();
}

test("ganzes Sheet ziehen: Inhalt nach oben → full, nach unten → peek", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Stufen sind mobil relevant");
  const { sheet, kopf } = await verbindungsdetail(page);
  await expect(sheet).toHaveAttribute("data-snap", "peek");

  // Ein Tipp auf den Inhalt (keine Bewegung) hebt nicht mehr schlagartig an.
  await kopf.click();
  await page.waitForTimeout(400);
  await expect(sheet).toHaveAttribute("data-snap", "peek");

  // Ziehen irgendwo im Inhalt (hier: Zeitzeile im Kopf) folgt dem Finger.
  await ziehen(page, kopf, -420);
  await expect(sheet).toHaveAttribute("data-snap", "full");
  await page.waitForTimeout(400);

  // Auf full zurueck nach unten ziehen legt wieder peek ein.
  await ziehen(page, kopf, 460);
  await page.waitForTimeout(400);
  await expect(sheet).toHaveAttribute("data-snap", "peek");
});
