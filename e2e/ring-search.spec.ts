import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Schnellwahl-Ring: zwei Halte antippen (die tastatur-/screenreader-freundliche
 * Variante) startet die normale Verbindungssuche. Der Ring ersetzt die
 * Suchmaske nicht, er ist ein zusaetzlicher Einstieg.
 */
const FAVS = [
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,6,7" },
  { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,6,7" },
];

test("Schnellwahl: zwei Halte antippen oeffnet die Verbindungssuche", async ({ page, isMobile }) => {
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("sta-mbk:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, FAVS);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);

  // Mobil ist die Maske zugeklappt — erst aufklappen, dann die Schaltfläche.
  if (isMobile) {
    await page.locator("[data-search-form]").first().dispatchEvent("pointerdown");
    await page.waitForTimeout(500);
  }
  await page.getByRole("button", { name: "Schnellwahl öffnen" }).click();

  const ring = page.getByRole("dialog", { name: "Schnellwahl" });
  await expect(ring).toBeVisible();

  await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
  await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();

  // Ergebnis ist die normale Verbindungssuche, der Ring schliesst sich.
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 45_000 });
  await expect(ring).toHaveCount(0);
});
