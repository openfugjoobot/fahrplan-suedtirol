import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";
import { freieHaltestelleKlicken, freieKartenflaeche, warteAufKarte } from "./helpers/map";

/**
 * Das Haltestellen-Popover gehört zur Haltestelle: ein Tipp auf einen
 * beliebigen anderen Kartenpunkt schließt es. Vorher blieb es auf dem
 * Touchscreen stehen, weil Leaflets eigenes `preclick`-Schließen den
 * Klick-Handler nicht zuverlässig erreichte.
 */
test("Tipp auf die Karte schließt das Haltestellen-Popup", async ({ page, isMobile }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);

  /*
    Der Klickpunkt kommt aus `__stops` + `map.project`, nicht aus einem
    DOM-Knoten: seit der MapLibre-Umstellung gibt es keine `.stop-dot`s mehr.
  */
  const ziel = await freieHaltestelleKlicken(page, isMobile);
  expect(ziel, "keine freie Haltestelle getroffen").not.toBeNull();
  await expect(page.locator(".maplibregl-popup")).toBeVisible({ timeout: 10_000 });

  /*
    Freie Kartenfläche suchen: nicht im Popup, nicht im Sheet, nicht in der
    Suche und nicht unter dem Scrim.
  */
  const leer = await freieKartenflaeche(page);
  expect(leer, "keine freie Kartenfläche gefunden").not.toBeNull();

  await page.mouse.click(leer!.x, leer!.y);
  await expect(page.locator(".maplibregl-popup")).toHaveCount(0, { timeout: 5000 });
});
