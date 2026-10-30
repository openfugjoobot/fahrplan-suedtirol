import { test, expect, type Page } from "@playwright/test";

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
      if (url.includes("/api/")) window.__req?.push(url.split("/api/")[1].split("?")[0]);
      return orig(input, init);
    };
  });
}

async function freienMarkerKlicken(page: Page, mobil: boolean): Promise<boolean> {
  const punkt = await page.evaluate((m: boolean) => {
    const b = [...document.querySelectorAll<HTMLElement>(".stop-dot")]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => (m
        ? r.x > 20 && r.x < window.innerWidth - 20 && r.y > window.innerHeight * 0.45 && r.y < window.innerHeight - 100
        : r.x > 480 && r.x < 1200 && r.y > 150 && r.y < 750))
      .find((r) => {
        const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return Boolean((el as Element | null)?.closest(".stop-dot"));
      });
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
  }, mobil);
  if (!punkt) return false;
  await page.mouse.click(punkt.x, punkt.y);
  return true;
}

test("Start aus dem Popover zeigt die Abfahrten dieser Haltestelle", async ({ page, isMobile }) => {
  await page.goto("/de", { waitUntil: "networkidle" });
  await page.waitForTimeout(4000);
  await page.locator(".stop-dot").first().waitFor({ timeout: 25_000 });

  await zaehleAnfragen(page);
  expect(await freienMarkerKlicken(page, isMobile)).toBe(true);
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
    Bewusst gewaehlte Abfahrten einer Haltestelle ziehen das Sheet ganz auf
    (so steht es in `useSearchView`: „bewusst aufgerufene Abfahrten einer
    Haltestelle: ganz aufgezogen"). Nur der GPS-Startumkreis bleibt klein.
  */
  await expect(page.locator("[data-testid='drag-sheet']")).toHaveAttribute("data-snap", "full");
  await expect(page.getByRole("button", { name: /Abfahrten|Ankünfte/ }).first()).toBeVisible({ timeout: 10_000 });
});

test("Start aus dem Popover mit Ziel sucht Verbindungen", async ({ page, isMobile }) => {
  await page.goto("/de", { waitUntil: "networkidle" });
  await page.waitForTimeout(4000);
  await page.locator(".stop-dot").first().waitFor({ timeout: 25_000 });

  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.waitForTimeout(1000);

  await zaehleAnfragen(page);
  expect(await freienMarkerKlicken(page, isMobile)).toBe(true);
  await expect(page.locator(".maplibregl-popup")).toBeVisible({ timeout: 10_000 });
  await page.locator(".stop-popup__actions button").first().click();

  await expect
    .poll(async () => (await page.evaluate(() => window.__req ?? [])).includes("connections"), { timeout: 20_000 })
    .toBe(true);
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 20_000 });
});
