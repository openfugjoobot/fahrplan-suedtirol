import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";
import { abstandZurMitte, freieHaltestelleKlicken, freieKartenflaeche, warteAufKarte } from "./helpers/map";

/**
 * Jedes Sheet klappt die Suchmaske zu, bevor es aufgeht. Vorher blieb sie bei
 * Meldungen, Filter und Fahrpreisen stehen und lag ueber dem Blattkopf — auf
 * dem Telefon war der X-Knopf der Meldungen dadurch verdeckt.
 */

async function maskeZugeklappt(page: Page): Promise<boolean> {
  // Die Maske misst sich ueber `--chrome-top` (Unterkante Topbar + Maske).
  return page.evaluate(() => {
    const form = document.querySelector("form[data-search-form]");
    if (!form) return true;
    const r = form.getBoundingClientRect();
    // Zugeklappt ist sie ein schmaler Streifen; offen deutlich hoeher.
    return r.height < 140;
  });
}

test("Meldungen klappen die Suchmaske zu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobil ist die Maske der Knackpunkt");
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);

  // Maske zuerst aufklappen, dann Meldungen oeffnen.
  await page.locator("[data-search-form]").first().dispatchEvent("pointerdown");
  await page.waitForTimeout(600);

  await page.getByRole("button", { name: /Meldungen/ }).first().click();
  await expect(page.getByRole("dialog", { name: "Meldungen" }).last()).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(600);

  expect(await maskeZugeklappt(page), "Suchmaske muss zugeklappt sein").toBe(true);

  // Und der Schliessen-Knopf ist erreichbar (nicht von der Maske verdeckt).
  await page.getByRole("button", { name: "Meldungen schließen", exact: true }).click();
  await page.waitForTimeout(600);
  await expect(page.getByRole("button", { name: "Meldungen schließen", exact: true })).toHaveCount(0);
});

test("Formular-Tipp klappt die Suche auf, Karten-Tipp zu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "die Maske klappt nur mobil");
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);

  // Zugeklappt: die Verkehrsmittel-Chips fehlen.
  await expect(page.getByRole("button", { name: "Bus" })).toHaveCount(0);

  // Tipp auf das Formular: auf (Chips da).
  await page.locator("[data-search-form]").first().dispatchEvent("pointerdown");
  await expect(page.getByRole("button", { name: "Bus" })).toBeVisible();

  // Tipp auf die freie Karte: zu.
  const punkt = await freieKartenflaeche(page);
  expect(punkt, "keine freie Kartenfläche gefunden").not.toBeNull();
  await page.mouse.click(punkt!.x, punkt!.y);
  await expect(page.getByRole("button", { name: "Bus" })).toHaveCount(0);
});


test("Haltestelle antippen klappt die Suchmaske zu und zentriert den Halt", async ({ page, isMobile }) => {
  test.skip(!isMobile, "die Maske klappt nur mobil");
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);

  // Maske aufklappen: die Verkehrsmittel-Chips erscheinen.
  await page.locator("[data-search-form]").first().dispatchEvent("pointerdown");
  await expect(page.getByRole("button", { name: "Bus" })).toBeVisible();

  const treffer = await freieHaltestelleKlicken(page, isMobile);
  expect(treffer, "keine freie Haltestelle getroffen").not.toBeNull();
  await expect(page.locator(".maplibregl-popup")).toBeVisible({ timeout: 10_000 });

  // Die Maske klappt beim Tipp auf den Halt zu (Wunsch 17.12.).
  await expect(page.getByRole("button", { name: "Bus" })).toHaveCount(0);

  // Und der Halt steht in der Mitte des freien Felds, nicht unter der Maske.
  await expect
    .poll(async () => await abstandZurMitte(page), { timeout: 5_000 })
    .toBeLessThan(60);
});
