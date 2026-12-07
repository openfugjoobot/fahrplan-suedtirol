import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Zwischen 721 und 767 px galt weder das Blatt- noch das Desktop-Layout:
 * `useIsMobile` endete bei 720 px, Tailwinds `md:` beginnt erst bei 768 px.
 * In dem Fenster lag die Suchkarte im normalen Fluss und die Karte fehlte
 * (gemeldet 07.12.). Seit `useIsMobile` dieselbe Grenze wie `md:` nutzt, ist
 * 740 px eindeutig mobil.
 *
 * Den Griff unten gibt es nur im mobilen Zweig (`mobile`-Prop der Suchkarte) —
 * er ist damit der Marker fuer die Blatt-Ansicht.
 */
test("740 px nutzt das Blatt-Layout statt eines toten Bereichs", async ({ page, isMobile }) => {
  test.skip(isMobile, "die Mobil-Projektbreite ist bereits 390 px");
  await page.setViewportSize({ width: 740, height: 900 });
  await page.goto(APP_PATH);

  await expect(page.getByRole("button", { name: "Suchmaske öffnen" })).toBeVisible();

  // Die Suchkarte ist das mobile Blatt (8 px Rand), nicht die 420er Spalte.
  const karte = await page.locator("[data-search-form]").boundingBox();
  expect(karte).not.toBeNull();
  if (!karte) return;
  expect(karte.x).toBeLessThanOrEqual(10);
  expect(karte.width).toBeGreaterThan(700);
  expect(karte.x + karte.width).toBeLessThanOrEqual(740);
});
