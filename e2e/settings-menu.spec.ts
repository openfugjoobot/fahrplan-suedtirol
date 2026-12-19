import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Das Einstellungsmenue bleibt gleich hoch, auch wenn in einer Unterseite
 * weniger Zeilen stehen (gemeldet 19.12.: es sprang zwischen gross und klein).
 */
test("Einstellungsmenue behaelt beim Wechsel in Unterseiten dieselbe Hoehe", async ({
  page,
}) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  const trigger = page.getByRole("button", { name: "Einstellungen" });
  await expect(trigger).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);

  await trigger.click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const overview = await menu.boundingBox();
  expect(overview).not.toBeNull();
  if (!overview) return;

  for (const [label, pattern] of [
    ["Karte", /^Karte/],
    ["Darstellung", /^Darstellung/],
    ["Sprache", /^Sprache/],
  ] as const) {
    await menu.getByRole("menuitem", { name: pattern }).click();
    await expect(menu.getByRole("menuitem", { name: "Zurück" })).toBeVisible();
    await expect
      .poll(async () => (await menu.boundingBox())?.height ?? 0, {
        message: `Hoehe der Unterseite ${label}`,
      })
      .toBeCloseTo(overview.height, 0);
    await menu.getByRole("menuitem", { name: "Zurück" }).click();
    await expect(menu.getByRole("menuitem", { name: /^Karte/ })).toBeVisible();
  }
});
