import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Kopfzeile bei „Schriftgröße: Groß".
 *
 * Gemeldet 16.12.: die lange Marke schob den Einstellungen-Knopf über den
 * rechten Rand (gemessen: Knopf endete bei x=403 in einem 390-px-Fenster).
 * Die Marke muss schrumpfen dürfen, die Knöpfe bleiben stehen.
 */
test("bei Schriftgroesse gross passt die Kopfzeile ins Bild", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Der Überlauf war mobil");

  await page.addInitScript(() => {
    try {
      localStorage.setItem("fahrplan:text-size", "large");
    } catch {
      /* privater Modus */
    }
  });
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });

  const einstellungen = page.getByRole("button", { name: "Einstellungen" });
  await expect(einstellungen).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);

  const box = await einstellungen.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  if (!box || !viewport) return;

  expect(box.x, "Knopf links ausserhalb").toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, "Knopf rechts ausserhalb").toBeLessThanOrEqual(viewport.width + 0.5);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "waagerechter Seiten-Ueberlauf").toBeLessThanOrEqual(1);
});
