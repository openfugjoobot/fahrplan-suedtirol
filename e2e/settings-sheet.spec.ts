import { test, expect } from "@playwright/test";
import {
  APP_PATH,
  oeffneEinstellungen,
  schliesseEinstellungen,
} from "./helpers/app";

/**
 * Die Einstellungen sind seit dem 25.12. ein Sheet wie Meldungen und
 * Fahrtenbuch: mobil ein ziehbares Bottom-Sheet, das auf `full` startet, auf
 * dem Desktop die Karte in der linken Spalte. Vorher war es ein Dropdown, das
 * beim Wechsel in eine Unterseite in der Hoehe sprang (gemeldet 19.12.).
 */
test("Einstellungen oeffnen als volles Sheet, Unterseite bleibt stehen", async ({
  page,
  isMobile,
}) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  const sheet = await oeffneEinstellungen(page);
  // Wie bei Meldungen und Fahrtenbuch: die Suchmaske im Hintergrund weicht.
  await expect(page.locator("[data-search-layer]")).toBeHidden();
  const dragSheet = page.getByTestId("drag-sheet").filter({ has: sheet });
  await expect(dragSheet).toBeVisible();

  if (isMobile) {
    await expect(dragSheet).toHaveAttribute("data-snap", "full");
    await expect(dragSheet.getByTestId("drag-handle")).toBeVisible();
  } else {
    // Desktop: Karte in der linken Spalte (420 px), nicht zentriert.
    const box = await dragSheet.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeCloseTo(420, 0);
      expect(box.x).toBeGreaterThanOrEqual(20);
      expect(box.x).toBeLessThan(40);
    }
  }

  // Unterseite: die Wahl setzt den Wert, das Sheet bleibt offen.
  await sheet.getByRole("button", { name: /^Karte/ }).click();
  const satellit = sheet.getByRole("button", { name: "Satellit" });
  await satellit.click();
  await expect(satellit).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: "Zurück" })).toBeVisible();

  // „Zurueck" fuehrt in die Uebersicht, nicht aus dem Sheet.
  await sheet.getByRole("button", { name: "Zurück" }).click();
  await expect(sheet.getByRole("button", { name: /^Karte/ })).toBeVisible();

  // Nur das X schliesst.
  await schliesseEinstellungen(page);
  await expect(page.getByRole("button", { name: "Einstellungen" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.locator("[data-search-layer]")).toBeVisible();
});
