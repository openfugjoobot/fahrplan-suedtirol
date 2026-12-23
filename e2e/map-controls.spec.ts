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
      dragRotate: { isEnabled: () => boolean };
      touchZoomRotate: { isEnabled: () => boolean };
      setBearing: (bearing: number) => unknown;
    };
  }
}

async function kartenZoom(page: Page): Promise<number> {
  return page.evaluate(() => window.__map?.getZoom() ?? -1);
}

async function kartenDrehung(page: Page): Promise<number> {
  return page.evaluate(() => window.__map?.getBearing() ?? 0);
}

/**
 * Kartenbedienung = MapLibres eigene Controls (Zoom, Kompass, Standort).
 *
 * Seit 23.12. gibt es die frueher eigene Knopfreihe in `AppShell` nicht mehr:
 * kein Aufklapp-Schalter, kein Nord-/Kurs-Knopf, kein eigenes Fadenkreuz. Was
 * hier steht, ist deshalb bewusst gegenlaeufig zum alten Spec formuliert —
 * `map-zoom-in` und `map-view-mode` gibt es nicht mehr.
 */
test.describe("Kartenbedienung", () => {
  test("native Zoom-Knoepfe und Kompass stehen unten rechts und steuern die Karte", async ({
    page,
  }) => {
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await warteAufKarte(page);

    const zoomIn = page.locator(".maplibregl-ctrl-zoom-in");
    const zoomOut = page.locator(".maplibregl-ctrl-zoom-out");
    const kompass = page.locator(".maplibregl-ctrl-compass");
    await expect(zoomIn).toBeVisible();
    await expect(zoomOut).toBeVisible();
    await expect(kompass).toBeVisible();

    // Keine eigene Reihe mehr.
    await expect(page.locator('[data-testid="map-nav"]')).toHaveCount(0);

    /*
      Lage: unten rechts, oberhalb der Attributionsleiste. Die Attribution wird
      von MapLibre beim Bau der Karte einghaengt, also VOR den Controls; die
      Ecke ist per `column-reverse` gedreht, damit die Knoepfe oben stehen.
    */
    const lage = await page.evaluate(() => {
      const gruppe = document
        .querySelector(".maplibregl-ctrl-zoom-in")
        ?.closest(".maplibregl-ctrl-group")
        ?.getBoundingClientRect();
      const scale = document.querySelector(".maplibregl-ctrl-scale")?.getBoundingClientRect();
      const attrib = document.querySelector(".maplibregl-ctrl-attrib")?.getBoundingClientRect();
      return {
        gruppe: gruppe
          ? { left: gruppe.left, right: gruppe.right, top: gruppe.top, bottom: gruppe.bottom }
          : null,
        scale: scale ? { left: scale.left } : null,
        attrib: attrib ? { top: attrib.top } : null,
        breite: window.innerWidth,
      };
    });
    expect(lage.gruppe, "Kartenbedienung nicht gefunden").not.toBeNull();
    expect(lage.scale, "Massstab nicht gefunden").not.toBeNull();
    if (!lage.gruppe || !lage.scale) return;

    expect(lage.gruppe.left).toBeGreaterThan(lage.breite / 2);
    expect(lage.breite - lage.gruppe.right).toBeLessThan(40);
    expect(lage.scale.left).toBeLessThan(lage.breite / 2);
    if (lage.attrib) {
      expect(lage.gruppe.bottom).toBeLessThanOrEqual(lage.attrib.top);
    }

    const vorher = await kartenZoom(page);
    await zoomIn.click();
    await expect
      .poll(async () => await kartenZoom(page), { timeout: 10_000 })
      .toBeGreaterThan(vorher + 0.1);

    const nachHinein = await kartenZoom(page);
    await zoomOut.click();
    await expect
      .poll(async () => await kartenZoom(page), { timeout: 10_000 })
      .toBeLessThan(nachHinein - 0.1);
  });

  test("die Karte dreht frei, der Kompass holt sie nach Norden", async ({ page }) => {
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await warteAufKarte(page);

    /*
      Grundzustand ist frei drehen: kein Modus gibt die Ausrichtung vor. Frueher
      war das Drehen per Geste in „Norden oben" gesperrt und der freie Modus ein
      eigener dritter Zustand (gemeldet 22.12.).
    */
    expect(await page.evaluate(() => window.__map?.dragRotate.isEnabled())).toBe(true);
    expect(await page.evaluate(() => window.__map?.touchZoomRotate.isEnabled())).toBe(true);

    await page.evaluate(() => window.__map?.setBearing(-40));
    await expect
      .poll(async () => Math.abs((await kartenDrehung(page)) + 40), { timeout: 5_000 })
      .toBeLessThan(2);
    // Eine gedrehte Karte bleibt gedreht: niemand zieht sie zurueck.
    await page.waitForTimeout(400);
    expect(Math.abs((await kartenDrehung(page)) + 40)).toBeLessThan(2);

    // Der Kompass ist der Rueckweg nach Norden.
    await page.locator(".maplibregl-ctrl-compass").click();
    await expect
      .poll(async () => Math.abs(await kartenDrehung(page)), { timeout: 5_000 })
      .toBeLessThan(1);
  });

  test("Kompass und Zoom sind beschriftet und per Tastatur erreichbar", async ({ page }) => {
    /*
      Die Knoepfe sind echte MapLibre-Buttons. MapLibre liest seine
      Uebersetzungstabelle nur im Konstruktor — die Beschriftung reicht deshalb
      `useMapControls` nach. Vorher war die eigene Reihe aus dem
      Accessibility-Baum genommen (Wunsch 21.12.).
    */
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await warteAufKarte(page);

    await expect(page.getByRole("button", { name: "Hineinzoomen" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Herauszoomen" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Nach Norden ausrichten" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Standort ermitteln" })).toBeVisible();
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

      const zoomIn = page.locator(".maplibregl-ctrl-zoom-in");
      if (testInfo.project.name === "mobile") {
        await expect(zoomIn).toBeHidden();
        await page.getByRole("button", { name: "Ergebnisse schließen" }).click();
        await expect(sheet).toHaveCount(0, { timeout: 10_000 });
        await expect(zoomIn).toBeVisible();
      } else {
        // Desktop: auch mit offener Ergebnisliste immer unten rechts.
        await expect(zoomIn).toBeVisible();
      }

      // Desktop: Standort-Knopf zieht die Karte zur aktuellen GPS-Position.
      // (Mobil hat der Startup-Fix die Karte ggf. noch im Fokus; die Sichtbarkeit
      // des Knopfs deckt der Test darueber fuer beide Projekte ab.)
      if (testInfo.project.name === "desktop") {
        await page.evaluate(() =>
          window.__map?.easeTo({ center: [11.6, 46.6], zoom: 13, duration: 0 }),
        );
        await expect
          .poll(async () => await page.evaluate(() => window.__map?.getCenter().lng ?? 0))
          .toBeGreaterThan(11.5);

        await page.locator(".maplibregl-ctrl-geolocate").click();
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
        /*
          Der Zoom bleibt, wie ihn das Control vorfindet (strikt nativ, siehe
          ADR 0008) — hier wird er aber nicht geprueft: der Start-Fokus der App
          zoomt beim ersten Fix selbst auf `LOCATION_FOCUS_ZOOM` (15), und
          welcher der beiden Laeufe zuletzt drankommt, haengt am Timing.
        */
      }
    });
  });
});
