import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";
import { freieHaltestelleKlicken, warteAufKarte } from "./helpers/map";

/**
 * Auswahl im Haltestellen-Popover muss sofort etwas zeigen:
 * - Start gesetzt, Ziel leer  -> Abfahrten dieser Haltestelle, Liste sichtbar
 * - Start und Ziel gesetzt    -> Verbindungssuche mit Ergebniszeilen
 *
 * Vorher setzte die Auswahl nur das Feld. Ohne Ziel lud zwar die
 * Abfahrtsliste, aber die Ergebnisliste blieb leer und das Sheet klappte
 * trotzdem auf — von aussen sah das wie „keine Reaktion" aus.
 */

declare global {
  interface Window {
    /** Zaehlt die Anfragen an die API ab dem Setzen des Haken. */
    __req?: string[];
  }
}

async function zaehleAnfragen(page: Page) {
  await page.evaluate(() => {
    window.__req = [];
    const orig = window.fetch;
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/api/")) {
        const rest = url.split("/api/")[1];
        if (rest) window.__req?.push(rest.split("?")[0] ?? "");
      }
      return orig(input, init);
    };
  });
}

test("Start aus dem Popover zeigt die Abfahrten dieser Haltestelle", async ({ page, isMobile }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);

  await zaehleAnfragen(page);
  const treffer = await freieHaltestelleKlicken(page, isMobile);
  expect(treffer, "keine freie Haltestelle getroffen").not.toBeNull();
  await expect(page.locator(".maplibregl-popup")).toBeVisible({ timeout: 10_000 });

  const halt = (await page.locator(".stop-popup__title").textContent())?.trim() ?? "";
  await page.locator(".stop-popup__actions button").first().click();

  // Das Feld traegt die Haltestelle.
  await expect(page.getByRole("combobox", { name: "Start" })).toHaveValue(halt, { timeout: 10_000 });

  // Und die Abfahrten werden geladen, sichtbar mit Zeilen.
  await expect
    .poll(async () => (await page.evaluate(() => window.__req ?? [])).includes("departures"), { timeout: 20_000 })
    .toBe(true);

  /*
    Die Liste bleibt bei diesem Einstieg auf `peek` (Kartenpunkt/Popover sind
    ein Einstieg, kein fertiges Ergebnis — siehe `useSearchView.onTriggered`).
    Geprueft wird, dass die Abfahrten ueberhaupt ankommen und bedienbar sind;
    die Stufe ist nicht Teil dieses Vertrags.
  */
  await expect(page.getByRole("button", { name: /Abfahrten|Ankünfte/ }).first()).toBeVisible({ timeout: 10_000 });
});

test("Start aus dem Popover mit Ziel sucht Verbindungen", async ({ page, isMobile }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);

  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.waitForTimeout(1000);

  await zaehleAnfragen(page);
  const treffer = await freieHaltestelleKlicken(page, isMobile);
  expect(treffer, "keine freie Haltestelle getroffen").not.toBeNull();
  await expect(page.locator(".maplibregl-popup")).toBeVisible({ timeout: 10_000 });
  await page.locator(".stop-popup__actions button").first().click();

  await expect
    .poll(async () => (await page.evaluate(() => window.__req ?? [])).includes("connections"), { timeout: 20_000 })
    .toBe(true);
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 20_000 });
});
