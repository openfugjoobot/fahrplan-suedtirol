import { test, expect, type Page } from "@playwright/test";

/**
 * Alle Blaetter sollen gleich ein- und austreten. Vorher hatten nur Liste und
 * Detail die Animation (`data-sheet-state`), Filter, Fahrpreise und Meldungen
 * erschienen hart.
 */
async function hatAnimation(page: Page, testId: string) {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-sheet-state]`);
    return { state: el?.getAttribute("data-sheet-state") ?? null, testId: id };
  }, testId);
}

test("Meldungen treten ein und aus", async ({ page }) => {
  await page.goto("/de", { waitUntil: "networkidle" });
  await page.waitForTimeout(3500);

  await page.getByRole("button", { name: /Meldungen/ }).first().click();
  // Beim Oeffnen traegt der Wrapper den Zustand `open`.
  await expect.poll(async () => (await hatAnimation(page, "messages")).state).toBe("open");

  // Schliessen ueber den X-Knopf (Meldungen reagieren nicht auf Escape).
  // Nur der Schliessen-Knopf im Blattkopf traegt diesen Namen.
  await page.getByRole("button", { name: "Meldungen schließen", exact: true }).click();
  await page.waitForTimeout(120);
  const waehrendExit = await page.evaluate(() =>
    [...document.querySelectorAll("[data-sheet-state]")].map((el) => el.getAttribute("data-sheet-state")));
  expect(waehrendExit, "waehrend des Austritts muss `exit` gesetzt sein").toContain("exit");

  // ... und ist danach weg.
  await page.waitForTimeout(600);
  const danach = await page.evaluate(() => document.querySelectorAll("[data-sheet-state]").length);
  expect(danach).toBe(0);
});

test("Meldungen haben einen Griff wie die anderen Blaetter", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Griff ist nur mobil sichtbar");
  await page.goto("/de", { waitUntil: "networkidle" });
  await page.waitForTimeout(3500);
  await page.getByRole("button", { name: /Meldungen/ }).first().click();
  await expect(page.getByTestId("drag-handle").first()).toBeVisible();
});
