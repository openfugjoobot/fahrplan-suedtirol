import { test, expect, type Page } from "@playwright/test";
import { APP_PATH, mockStopSuggestions } from "./helpers/app";

/**
 * Ziel entfernen: die Kamera gehoert wieder der Start-Haltestelle.
 *
 * Gemeldet (12.12.): Nach einer Verbindungssuche blieb die Karte beim Entfernen
 * des Ziels „irgendwo" — auf dem Routen-Ausschnitt. Zwei Ursachen:
 *
 *   1. Der Fokusflug war gespiegelt und mit der Zoomstufe VOR dem Flug
 *      gerechnet. Aus dem Routen-Zoom (z10.8) landete die Haltestelle bei
 *      `x = -3359`, also weit links vom Bild.
 *   2. Der Fokus-Merker (`lastFocusRef`) hielt den Schluessel `stop:<id>` von
 *      der ersten Wahl — beim Zurueckkommen auf dieselbe Haltestelle stieg der
 *      Effekt aus und die Kamera blieb ganz stehen.
 *
 * Geprueft wird am Ende die projizierte Position der Haltestelle, nicht nur
 * „die Kamera hat sich bewegt": sie muss im Bild und rechts der Kartenmitte
 * stehen (links liegt auf dem Desktop die Suchspalte).
 */

interface Kamerastand {
  lat: number;
  lon: number;
  zoom: number;
}

async function kamerastand(page: Page): Promise<Kamerastand | null> {
  return page.evaluate(
    () => (window as unknown as { __cam?: Kamerastand }).__cam ?? null,
  );
}

/** Bildschirmposition einer gezeichneten Haltestelle (Canvas-Koordinaten). */
async function haltPosition(page: Page, name: string) {
  return page.evaluate((gesucht: string) => {
    const map = (window as unknown as {
      __map?: {
        project: (lngLat: [number, number]) => { x: number; y: number };
        getCanvas: () => HTMLCanvasElement;
      };
    }).__map;
    const stops = (window as unknown as {
      __stops?: Array<{ name: string; lat: number; lon: number }>;
    }).__stops ?? [];
    if (!map) return null;
    const stop = stops.find((s) => s.name === gesucht);
    if (!stop) return null;
    const punkt = map.project([stop.lon, stop.lat]);
    return { x: punkt.x, y: punkt.y, w: map.getCanvas().clientWidth, h: map.getCanvas().clientHeight };
  }, name);
}

test("Ziel entfernen fokussiert die Start-Haltestelle", async ({ page, isMobile }) => {
  test.skip(isMobile, "Mobil ist die Maske nach der Suche zugeklappt; der Weg ist derselbe.");

  await mockStopSuggestions(page);
  await page.goto(APP_PATH);

  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.locator("[role=option]").first().click();
  const startName = await page.getByRole("combobox", { name: "Start" }).inputValue();

  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.locator("[role=option]").first().click();

  const rows = page.getByTestId("connection-row");
  await expect(rows.first()).toBeVisible({ timeout: 45_000 });
  await rows.first().click();
  await expect(page.getByRole("dialog", { name: /verbindungsdetails/i }).first()).toBeVisible();

  // Ziel leeren (X im Ziel-Feld) — die Route faellt weg, der Abfahrtsmodus greift.
  await page
    .getByRole("combobox", { name: "Ziel" })
    .locator("xpath=ancestor::div[1]//button[@aria-label='Eingabe löschen']")
    .first()
    .click();
  await expect(page.getByRole("combobox", { name: "Ziel" })).toHaveValue("");

  // Zoom der Abfahrtshaltestelle (z15) — vorher blieb die Kamera auf z10.8.
  await expect.poll(async () => (await kamerastand(page))?.zoom ?? 0, { timeout: 20_000 }).toBeGreaterThan(14);

  // Und die Haltestelle liegt wirklich im Bild, rechts der Kartenmitte.
  await expect
    .poll(async () => {
      const p = await haltPosition(page, startName);
      if (!p) return "nicht gezeichnet";
      if (p.x < 0 || p.x > p.w || p.y < 0 || p.y > p.h) return `ausserhalb (x=${Math.round(p.x)})`;
      return p.x > p.w / 2 ? "ok" : `links der Mitte (x=${Math.round(p.x)})`;
    }, { timeout: 20_000 })
    .toBe("ok");
});
