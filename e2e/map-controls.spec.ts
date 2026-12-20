import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";
import { warteAufKarte } from "./helpers/map";

declare global {
  interface Window {
    __map?: {
      getZoom: () => number;
      getBearing: () => number;
      getCenter: () => { lng: number; lat: number };
      easeTo: (options: {
        bearing?: number;
        center?: [number, number];
        zoom?: number;
        duration?: number;
      }) => unknown;
    };
  }
}

async function kartenZoom(page: Page): Promise<number> {
  return page.evaluate(() => window.__map?.getZoom() ?? -1);
}

async function kartenDrehung(page: Page): Promise<number> {
  return page.evaluate(() => window.__map?.getBearing() ?? 0);
}

test.describe("Kartenbedienung", () => {
  test("Zoom- und Nord-Knoepfe stehen ueber dem Massstab und steuern die Karte", async ({ page }) => {
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await warteAufKarte(page);

    // Die MapLibre-Navigation oben rechts ist weg, es gibt nur die eigene Reihe.
    await expect(page.locator(".maplibregl-ctrl-zoom-in")).toHaveCount(0);
    await expect(page.locator(".maplibregl-ctrl-zoom-out")).toHaveCount(0);

    const nav = page.getByTestId("map-nav");
    await expect(nav).toBeVisible();
    // Anfangs nur der Schalter; die Knoepfe erscheinen erst nach dem Klick.
    const schalter = page.getByRole("button", { name: "Kartenbedienung einblenden" });
    await expect(schalter).toBeVisible();
    await expect(page.getByRole("button", { name: "Hineinzoomen" })).toHaveCount(0);
    await schalter.click();
    await expect(page.getByRole("button", { name: "Hineinzoomen" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Herauszoomen" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Nach Norden ausrichten" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Standort ermitteln" })).toBeVisible();

    const lage = await page.evaluate(() => {
      const nav = document.querySelector("[data-testid='map-nav']")?.getBoundingClientRect();
      const scale = document.querySelector(".maplibregl-ctrl-scale")?.getBoundingClientRect();
      const attrib = document.querySelector(".maplibregl-ctrl-attrib")?.getBoundingClientRect();
      return {
        nav: nav ? { left: nav.left, right: nav.right, top: nav.top, bottom: nav.bottom } : null,
        scale: scale ? { left: scale.left, right: scale.right, top: scale.top, bottom: scale.bottom } : null,
        attrib: attrib ? { top: attrib.top, bottom: attrib.bottom } : null,
        breite: window.innerWidth,
      };
    });
    expect(lage.nav, "Kartenbedienung nicht gefunden").not.toBeNull();
    expect(lage.scale, "Massstab nicht gefunden").not.toBeNull();
    if (!lage.nav || !lage.scale) return;
    // Kartenknopf unten rechts, oberhalb der Attributionsleiste; Massstab links.
    expect(lage.nav.left).toBeGreaterThan(lage.breite / 2);
    expect(lage.scale.left).toBeLessThan(lage.breite / 2);
    expect(lage.scale.left).toBeGreaterThanOrEqual(0);
    expect(lage.breite - lage.nav.right).toBeLessThan(40);
    if (lage.attrib) {
      expect(lage.nav.bottom).toBeLessThanOrEqual(lage.attrib.top - 4);
    }

    const vorher = await kartenZoom(page);
    await page.getByRole("button", { name: "Hineinzoomen" }).click();
    await expect
      .poll(async () => await kartenZoom(page), { timeout: 10_000 })
      .toBeGreaterThan(vorher + 0.1);

    const nachHinein = await kartenZoom(page);
    await page.getByRole("button", { name: "Herauszoomen" }).click();
    await expect
      .poll(async () => await kartenZoom(page), { timeout: 10_000 })
      .toBeLessThan(nachHinein - 0.1);

    await page.evaluate(() => window.__map?.easeTo({ bearing: 42, duration: 0 }));
    await expect.poll(async () => await kartenDrehung(page), { timeout: 5_000 }).toBeGreaterThan(20);
    await page.getByRole("button", { name: "Nach Norden ausrichten" }).click();
    await expect
      .poll(async () => Math.abs(await kartenDrehung(page)), { timeout: 5_000 })
      .toBeLessThan(1);
  });

  test.describe("mit sichtbarem unteren Sheet", () => {
    test.use({
      permissions: ["geolocation"],
      geolocation: { latitude: 46.4972, longitude: 11.3506, accuracy: 10 },
    });

    test("mobil weicht die Bedienung dem Sheet und kommt danach zurueck, Desktop zeigt sie immer", async ({
      page,
    }, testInfo) => {
      await page.route("**/api/departures?*", (route) =>
        route.fulfill({ json: { stop: null, departures: [] } }),
      );

      await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
      await warteAufKarte(page);

      const sheet = page.getByTestId("drag-sheet");
      await expect(sheet.first()).toBeVisible({ timeout: 30_000 });

      const nav = page.getByTestId("map-nav");
      if (testInfo.project.name === "mobile") {
        await expect(nav).toBeHidden();
        await page.getByRole("button", { name: "Ergebnisse schließen" }).click();
        await expect(sheet).toHaveCount(0, { timeout: 10_000 });
        await expect(nav).toBeVisible();
      } else {
        // Desktop: auch mit offener Ergebnisliste immer unten rechts.
        await expect(nav).toBeVisible();
      }

      // Desktop: Standort-Knopf zieht die Karte zur aktuellen GPS-Position.
      // (Mobil hat der Startup-Fix die Karte ggf. noch im Fokus; die Sichtbarkeit
      // des Knopfs deckt der erste Test fuer beide Projekte ab.)
      if (testInfo.project.name === "desktop") {
        await page.getByRole("button", { name: "Kartenbedienung einblenden" }).click();
        await page.evaluate(() =>
          window.__map?.easeTo({ center: [11.6, 46.6], zoom: 13, duration: 0 }),
        );
        await expect
          .poll(async () => await page.evaluate(() => window.__map?.getCenter().lng ?? 0))
          .toBeGreaterThan(11.5);
        await page.getByRole("button", { name: "Standort ermitteln" }).click();
        await expect
          .poll(
            async () =>
              await page.evaluate(() => {
                const center = window.__map?.getCenter();
                if (!center) return false;
                return (
                  Math.abs(center.lng - 11.3506) < 0.05 &&
                  Math.abs(center.lat - 46.4972) < 0.05
                );
              }),
            { timeout: 10_000 },
          )
          .toBe(true);
      }
    });
  });
});
