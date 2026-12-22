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
 * Kurs der Karte, auf 0–360 normiert. MapLibre liefert die Drehung als
 * -180…180 — „Kurs 270" kommt dort als -90 an.
 */
async function kartenKurs(page: Page): Promise<number> {
  const bearing = await kartenDrehung(page);
  return ((bearing % 360) + 360) % 360;
}

test.describe("Kartenbedienung", () => {
  test("Zoom-Knoepfe und Kartenmodus stehen ueber dem Massstab und steuern die Karte", async ({ page }) => {
    /*
      Bildschirmausrichtung festnageln: Chromium meldet im Playwright-Profil
      „mobile" `angle: 90` (landscape-primary) trotz Hochformat-Viewport. Die
      Kursrechnung korrigiert das (siehe `screenAngle` in compass.ts) — fuer
      einen eindeutigen Erwartungswert hier Hochformat erzwingen.
    */
    await page.addInitScript(() => {
      Object.defineProperty(window.screen, "orientation", {
        configurable: true,
        value: { angle: 0, type: "portrait-primary" },
      });
    });
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await warteAufKarte(page);

    // Die MapLibre-Navigation oben rechts ist weg, es gibt nur die eigene Reihe.
    await expect(page.locator(".maplibregl-ctrl-zoom-in")).toHaveCount(0);
    await expect(page.locator(".maplibregl-ctrl-zoom-out")).toHaveCount(0);

    const nav = page.getByTestId("map-nav");
    await expect(nav).toBeVisible();
    // Die Reihe ist reine Sichtbedienung: nicht im Accessibility-Baum.
    await expect(nav).toHaveAttribute("aria-hidden", "true");
    // Anfangs nur der Schalter; die Knoepfe erscheinen erst nach dem Klick.
    const schalter = page.getByTestId("map-nav-toggle");
    await expect(schalter).toBeVisible();
    await expect(
      page.locator('[data-testid="map-nav-actions"]').locator(".."),
    ).toHaveAttribute("aria-hidden", "true");
    await schalter.click();
    await expect(page.getByTestId("map-zoom-in")).toBeVisible();
    await expect(page.getByTestId("map-zoom-out")).toBeVisible();
    /*
      Kartenmodus statt Nord-Knopf: im Modus „Norden oben" bietet der Knopf den
      Kurs-Modus an, in „Kurs folgen" das Zurueck auf Norden.
    */
    const modusKnopf = page.getByTestId("map-view-mode");
    await expect(modusKnopf).toBeVisible();
    await expect(page.getByTestId("map-locate")).toBeVisible();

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
    await page.getByTestId("map-zoom-in").click();
    await expect
      .poll(async () => await kartenZoom(page), { timeout: 10_000 })
      .toBeGreaterThan(vorher + 0.1);

    const nachHinein = await kartenZoom(page);
    await page.getByTestId("map-zoom-out").click();
    await expect
      .poll(async () => await kartenZoom(page), { timeout: 10_000 })
      .toBeLessThan(nachHinein - 0.1);

    /*
      Kartenmodus: „Norden oben" haelt die Karte gerade UND sperrt das Drehen
      per Geste — die Ausrichtung gibt der Modus vor. Zoomen bleibt erlaubt.
    */
    expect(await page.evaluate(() => window.__map?.dragRotate.isEnabled())).toBe(false);
    expect(await page.evaluate(() => window.__map?.touchZoomRotate.isEnabled())).toBe(true);
    expect(Math.abs(await kartenDrehung(page))).toBeLessThan(1);

    // Synthetischer Geraetekurs 90° -> Kurs 270° (360 - alpha).
    const kursSenden = () =>
      page.evaluate(() => {
        const event = new DeviceOrientationEvent("deviceorientation", {
          alpha: 90,
          beta: 0,
          gamma: 0,
        });
        Object.defineProperty(event, "absolute", { value: true });
        window.dispatchEvent(event);
      });

    // Im Modus „Norden oben" aendert der Kurs nichts.
    await kursSenden();
    await page.waitForTimeout(400);
    expect(Math.abs(await kartenDrehung(page))).toBeLessThan(1);

    // Umschalten auf „Kurs folgen": der Knopf ist gedrueckt und bietet Norden an.
    await modusKnopf.click();
    const nordKnopf = page.getByTestId("map-view-mode");
    await expect(nordKnopf).toHaveAttribute("aria-pressed", "true");
    // Sensor lauscht jetzt — Wert erneut senden, dann dreht die Karte mit.
    await page.waitForTimeout(300);
    await kursSenden();
    await expect
      .poll(async () => Math.abs((await kartenKurs(page)) - 270), { timeout: 10_000 })
      .toBeLessThan(2);

    /*
      Weiter auf „frei drehen": der Modus gibt keine Ausrichtung mehr vor,
      die Geste ist wieder erlaubt (gemeldet 22.12.: „ich kann die Karte nicht
      mehr mit den Fingern rotieren"). Zoomen bleibt in allen Modi erlaubt.
    */
    await nordKnopf.click();
    await expect
      .poll(async () => page.evaluate(() => window.__map?.dragRotate.isEnabled()), { timeout: 5_000 })
      .toBe(true);
    /*
      Ob die Zwei-Finger-Drehung scharf ist, laesst sich in MapLibre 6 nicht
      abfragen (der Handler kennt nur `isEnabled`). Geprueft wird deshalb, was
      zaehlt: die Karte laesst sich drehen und keiner zieht sie zurueck.
    */
    expect(await page.evaluate(() => window.__map?.touchZoomRotate.isEnabled())).toBe(true);
    // Eine gedrehte Karte bleibt gedreht: kein Modus zieht sie zurueck.
    await page.evaluate(() => window.__map?.setBearing(-40));
    await page.waitForTimeout(300);
    // `kartenDrehung` liefert -180…180 — die gedrehte Karte bleibt bei -40.
    expect(Math.abs((await kartenDrehung(page)) + 40)).toBeLessThan(2);

    // Und weiter auf „Norden oben": die Karte dreht wieder gerade.
    await nordKnopf.click();
    await expect
      .poll(async () => Math.abs(await kartenDrehung(page)), { timeout: 5_000 })
      .toBeLessThan(1);
    expect(await page.evaluate(() => window.__map?.dragRotate.isEnabled())).toBe(false);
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
        await page.getByTestId("map-nav-toggle").click();
        await page.evaluate(() =>
          window.__map?.easeTo({ center: [11.6, 46.6], zoom: 13, duration: 0 }),
        );
        await expect
          .poll(async () => await page.evaluate(() => window.__map?.getCenter().lng ?? 0))
          .toBeGreaterThan(11.5);
        await page.getByTestId("map-locate").click();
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
