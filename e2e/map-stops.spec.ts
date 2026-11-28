import { test, expect } from "@playwright/test";
import { haltestellenAnzahl, warteAufKarte } from "./helpers/map";
import { APP_PATH } from "./helpers/app";

/**
 * Karte zeigt Haltestellen in Bozen.
 *
 * Bis 30.10. suchte dieser Test `.stop-dot`-Knoten (Leaflet) und klickte einen
 * davon an. Seit der MapLibre-Umstellung malt die Karte in WebGL — es gibt sie
 * nicht mehr. Der Klick-Teil ist deshalb hier entfallen: auf Desktop trifft
 * kein Raster die rund 7 px grossen Halte zuverlaessig, und ein Fehlklick setzt
 * einen Kartenpunkt (gemessen 30.10.: 336 Versuche, kein Treffer).
 *
 * Was bleibt, ist die Aussage, die stabil pruefbar ist: die Karte hat echte
 * Haltestellen mit Namen und Koordinaten bekommen.
 */
test("Karte zeigt Haltestellen in Bozen", async ({ page }) => {
  await page.goto(APP_PATH);
  await warteAufKarte(page);

  expect(await haltestellenAnzahl(page)).toBeGreaterThan(5);

  const erste = await page.evaluate(() => {
    const stops = (window as unknown as { __stops?: Array<{ name: string; lat: number; lon: number }> }).__stops;
    return stops?.[0] ?? null;
  });
  expect(erste?.name?.length ?? 0).toBeGreaterThan(0);
  expect(Number.isFinite(erste?.lat ?? NaN)).toBe(true);
});
