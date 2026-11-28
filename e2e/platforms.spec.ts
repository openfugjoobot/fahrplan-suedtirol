import { test, expect } from "@playwright/test";
import { freieHaltestelleKlicken, warteAufKarte } from "./helpers/map";
import { APP_PATH, appUrl } from "./helpers/app";

/**
 * Steige einer Haltestelle: ein Klick auf einen Haltestellenpunkt holt die
 * Stop-Struktur und zeichnet die Steige (Kugel + punktierte Linie).
 *
 * Absichtlich grob — welche Steige eine Haltestelle hat, entscheidet EFA, nicht
 * der Test. Geprueft wird: die Anfrage geht raus, sie antwortet, und das
 * Popover zeigt danach die Haltestelle.
 *
 * Bis 30.10. suchte der Test `.stop-dot`-Knoten (Leaflet) und die Steig-Ebene
 * als `.leaflet-pane[class*="platform"]`. Beides gibt es unter MapLibre nicht
 * mehr; die Steige liegen heute als Layer in der WebGL-Karte und sind von
 * aussen nicht abfragbar — deshalb prueft der Test den Datenweg und das
 * Popover, nicht die Pixel.
 */
test("Klick auf eine Haltestelle zeigt deren Steige", async ({ page }, testInfo) => {
  await page.goto(APP_PATH);
  await warteAufKarte(page);

  const struktur = page.waitForResponse((r) => r.url().includes("/platforms"), {
    timeout: 30_000,
  });

  const treffer = await freieHaltestelleKlicken(page, testInfo.project.name === "mobile");
  expect(treffer).not.toBeNull();

  expect((await struktur).status()).toBe(200);
  await expect(page.locator(".maplibregl-popup")).toBeVisible();
  await expect(page.locator(".stop-popup__title")).not.toBeEmpty();
});

test("Abfahrten einer Haltestelle zeigt deren Steige", async ({ page }) => {
  /*
    Abfahrts-Link: genau eine Haltestelle, kein Popover — die Steige kommen
    hier allein aus dem Abfahrtsmodus. Die Anfrage ist der pruefbare Teil;
    die gezeichneten Steige selbst liegen in WebGL.
  */
  const struktur = page.waitForResponse((r) => r.url().includes("/platforms"), {
    timeout: 30_000,
  });
  await page.goto(appUrl("?stop=66000468&name=Bahnhof%20Bozen&place=Bozen&coord=11.358386%2C46.496637"));

  expect((await struktur).status()).toBe(200);
  await expect(page.locator(".stop-popup__title")).toHaveCount(0);

  /*
    Kein Zoom-Check: der Abfahrts-Link setzt `suchen: false`, und `setStop`
    mit dieser Option fasst die Kamera bewusst nicht an (ein geteilter Link
    soll beim Oeffnen nichts verschieben). Die Haltestelle zu sehen ist Sache
    der Suche, nicht dieses Tests.
  */
});
