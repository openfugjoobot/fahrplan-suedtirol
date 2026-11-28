import { test, expect, type Page } from "@playwright/test";
import { appUrl } from "./helpers/app";

/**
 * Prüft den offenen Punkt: Springt die Kamera nach dem Eintreffen von
 * Ergebnissen auf den Standort (`stop-focus`), obwohl eine Verbindungssuche
 * laufen sollte? Aufgezeichnet wird mit `?mapdebug=1` (`window.__mapMoves`).
 */

interface Move {
  quelle: string;
  start: number;
  ende: number;
  zoomSchritte: number;
  distanz: number;
}

declare global {
  interface Window {
    __mapMoves?: Move[];
    __mapMovesClear?: () => void;
  }
}

async function sucheOhneKarte(page: Page) {
  await page.goto(appUrl("?mapdebug=1"), { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();

  // Ab hier aufzeichnen: was bewegt die Karte, bevor wir etwas anklicken?
  await page.evaluate(() => window.__mapMovesClear?.());
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(5000);

  return page.evaluate(() => window.__mapMoves ?? []);
}

test("nach der Suche faehrt die Kamera nicht auf den Standort", async ({ page }) => {
  const moves = await sucheOhneKarte(page);
  const felder = await page.evaluate(() =>
    [...document.querySelectorAll("input")].map((i) => [i.getAttribute("aria-label"), i.value]));
  console.log("FELDER " + JSON.stringify(felder));
  console.log("CF " + JSON.stringify(await page.evaluate(() => (window as unknown as Record<string, unknown>).__cf ?? null)));
  console.log("BEWEGUNGEN " + JSON.stringify(moves.map((m) => ({
    quelle: m.quelle, zoom: m.zoomSchritte, distanz: m.distanz,
  }))));

  // Nach dem Absenden darf kein Standort-Fokus mehr feuern.
  const fokus = moves.filter((m) => m.quelle === "stop-focus");
  expect(fokus, `Standort-Fokus nach der Suche: ${JSON.stringify(fokus)}`).toHaveLength(0);
});
