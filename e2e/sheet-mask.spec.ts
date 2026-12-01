import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";
import { freieKartenflaeche, warteAufKarte } from "./helpers/map";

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

test("Griff schaltet die Suche um, Karten-Tipp klappt sie zu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "den Griff gibt es nur mobil");
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);

  // Zugeklappt: der Griff zeigt nach unten, die Verkehrsmittel-Chips fehlen.
  const auf = page.getByRole("button", { name: "Suchmaske öffnen" });
  await expect(auf).toBeVisible();
  await expect(page.getByRole("button", { name: "Bus" })).toHaveCount(0);

  // Griff auf: die Maske ist offen (Chips da), der Griff zeigt nach oben.
  await auf.click();
  await expect(page.getByRole("button", { name: "Bus" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Suchmaske schließen" })).toBeVisible();

  // Griff zu.
  await page.getByRole("button", { name: "Suchmaske schließen" }).click();
  await expect(page.getByRole("button", { name: "Bus" })).toHaveCount(0);

  // Zweiter Weg: aufklappen, dann auf die freie Karte tippen — auch zu.
  await page.getByRole("button", { name: "Suchmaske öffnen" }).click();
  await expect(page.getByRole("button", { name: "Bus" })).toBeVisible();
  const punkt = await freieKartenflaeche(page);
  expect(punkt, "keine freie Kartenfläche gefunden").not.toBeNull();
  await page.mouse.click(punkt!.x, punkt!.y);
  await expect(page.getByRole("button", { name: "Bus" })).toHaveCount(0);
});
