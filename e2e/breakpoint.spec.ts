import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Zwischen 721 und 767 px galt weder das Blatt- noch das Desktop-Layout:
 * `useIsMobile` endete bei 720 px, Tailwinds `md:` beginnt erst bei 768 px.
 * In dem Fenster lag die Suchkarte im normalen Fluss und die Karte fehlte
 * (gemeldet 07.12.). Seit `useIsMobile` dieselbe Grenze wie `md:` nutzt, ist
 * 740 px eindeutig mobil.
 *
 * Mobil ist die Suchmaske zugeklappt (keine Verkehrsmittel-Chips); der fruehere
 * Marker (der Griff unter der Maske) ist mit dem Entfernen der Pille entfallen.
 */
test("740 px nutzt das Blatt-Layout statt eines toten Bereichs", async ({ page, isMobile }) => {
  test.skip(isMobile, "die Mobil-Projektbreite ist bereits 390 px");
  await page.setViewportSize({ width: 740, height: 900 });
  await page.goto(APP_PATH);

  // Mobil zugeklappt: keine Verkehrsmittel-Chips sichtbar.
  await expect(page.getByRole("button", { name: "Bus" })).toHaveCount(0);

  // Die Suchkarte ist das mobile Blatt (8 px Rand), nicht die 420er Spalte.
  const karte = await page.locator("[data-search-form]").boundingBox();
  expect(karte).not.toBeNull();
  if (!karte) return;
  expect(karte.x).toBeLessThanOrEqual(10);
  expect(karte.width).toBeGreaterThan(700);
  expect(karte.x + karte.width).toBeLessThanOrEqual(740);
});
