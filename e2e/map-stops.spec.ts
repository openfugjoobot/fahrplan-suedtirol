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

/**
 * Herauszoomen darf die Haltestellen nicht mehr ausblenden (gemeldet 18.12.:
 * „Haltestellen und deren Cluster verschwinden beim Herauszoomen viel zu
 * frueh"). Unter z12 laedt die App den festen Ueberblick um Bozen; ab z10
 * bleiben Punkte und Cluster sichtbar, darunter sind die Layer selbst
 * unsichtbar.
 */
test("Haltestellen und Cluster bleiben beim Herauszoomen sichtbar", async ({ page }) => {
  await page.goto(APP_PATH);
  await warteAufKarte(page);

  await page.evaluate(() => {
    const map = (window as unknown as { __map?: { zoomTo: (zoom: number, options?: { duration?: number }) => void } }).__map;
    map?.zoomTo(10, { duration: 0 });
  });

  /* Der Ueberblick bringt den ganzen Haltestellenbestand (~3.500). */
  await page.waitForFunction(
    () => ((window as unknown as { __stops?: unknown[] }).__stops?.length ?? 0) > 500,
    undefined,
    { timeout: 30_000 },
  );

  await page.waitForFunction(
    () => {
      const map = (window as unknown as {
        __map?: { queryRenderedFeatures: (options: { layers: string[] }) => unknown[] };
      }).__map;
      return Boolean(
        map && map.queryRenderedFeatures({ layers: ["stops-cluster"] }).length > 0,
      );
    },
    undefined,
    { timeout: 30_000 },
  );
});

/**
 * Ab z15 loesen sich die Cluster auf (clusterMaxZoom 14): Einzelpunkte statt
 * Kreise mit Zahl. Vorher war es z17, zusammen mit dem Start bei z10 sind die
 * Stufen damit um zwei Ebenen nach vorn gerueckt (Wunsch 18.12.).
 */
test("zeigt ab z15 Einzelpunkte statt Cluster", async ({ page }) => {
  await page.goto(APP_PATH);
  await warteAufKarte(page);

  await page.evaluate(() => {
    const map = (window as unknown as { __map?: { zoomTo: (zoom: number, options?: { duration?: number }) => void } }).__map;
    map?.zoomTo(15, { duration: 0 });
  });

  /*
    Erst wenn die Kacheln der neuen Stufe wirklich gezeichnet sind, ist die
    Aussage belastbar: waehrend des Zoomens liegen kurz noch die Elternkacheln
    mit Clustern darunter (gemessen 18.12.).
  */
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const map = (window as unknown as {
            __map?: { queryRenderedFeatures: (options: { layers: string[] }) => unknown[] };
          }).__map;
          return map?.queryRenderedFeatures({ layers: ["stops-cluster"] }).length ?? -1;
        }),
      { timeout: 30_000 },
    )
    .toBe(0);

  const punkte = await page.evaluate(() => {
    const map = (window as unknown as {
      __map?: { queryRenderedFeatures: (options: { layers: string[] }) => unknown[] };
    }).__map;
    return map?.queryRenderedFeatures({ layers: ["stops-point"] }).length ?? 0;
  });
  expect(punkte).toBeGreaterThan(0);
});
