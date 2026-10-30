import type { Page } from "@playwright/test";

/**
 * Haltestellen auf der MapLibre-Karte finden — fuer E2E-Klicks.
 *
 * Die Karte malt in WebGL; im DOM gibt es keine `.stop-dot`-Knoten (Leaflet
 * hatte sie). Ein Test kann also nicht nachsehen, ob an einer Stelle ein Halt
 * liegt. Die Karte beantwortet das selbst und meldet es nach aussen:
 *
 *   `window.__hit`    letzter Klick: { point, stops, clusterId, stop }
 *   `window.__stops`  alle gezeichneten Halte (id, name, lat, lon)
 *   `window.__cam`    Kamerazustand (lat, lon, zoom)
 *
 * Siehe `src/components/map/mapHit.ts` — dieselbe Auskunft dient jedem
 * Aufrufer, nicht nur Tests.
 */

export interface Klickpunkt {
  x: number;
  y: number;
}

/**
 * Klickt ein Raster ueber den freien Kartenbereich ab, bis die Karte einen Halt
 * meldet. Zurueck kommt der Punkt und der Titel des Popovers.
 *
 * Der Treffer wird ueber `__hit` erkannt, nicht ueber das Popover: ein
 * Fehlklick setzt einen Kartenpunkt und oeffnet die Abfahrten-Suche, deren
 * Inhalt nicht „Kartenpunkt" heissen muss (gemessen 30.10.).
 */
export async function freieHaltestelleKlicken(
  page: Page,
  mobil: boolean,
): Promise<{ punkt: Klickpunkt; name: string } | null> {
  /*
    Zwei Raster: erst die freie Flaeche im Bild, dann eines um die Kartenmitte
    herum. Die Karte startet je Lauf mit anderem Ausschnitt (Install- und
    Warnbanner verschieben das Bild um 40–90 px), ein einzelnes Raster verfehlt
    sie dann.
  */
  const raster: Klickpunkt[] = [];
  const vonX = mobil ? 16 : 460;
  const bisX = mobil ? 374 : 1180;
  const vonY = mobil ? 180 : 130;
  const bisY = mobil ? 660 : 790;
  for (let y = vonY; y <= bisY; y += 16) {
    for (let x = vonX; x <= bisX; x += 16) raster.push({ x, y });
  }

  const frist = Date.now() + 25_000;

  for (const punkt of raster) {
    if (Date.now() > frist) return null;
    if (mobil) await page.touchscreen.tap(punkt.x, punkt.y).catch(() => {});
    else await page.mouse.click(punkt.x, punkt.y);
    await page.waitForTimeout(70);

    const hit = await page.evaluate(
      () =>
        (window as unknown as {
          __hit?: { stops?: string[]; stop?: { name?: string } | null };
        }).__hit ?? null,
      { timeout: 2000 } as never,
    );
    if (hit && (hit.stops?.length ?? 0) > 0) {
      const name = await page.evaluate(
        () => document.querySelector(".stop-popup__title")?.textContent?.trim() ?? null,
        { timeout: 2000 } as never,
      );
      return { punkt, name: name ?? hit.stop?.name ?? "" };
    }
    await page.keyboard.press("Escape").catch(() => {});
  }
  return null;
}

/** Karte steht und hat Haltestellen bekommen (Ersatz fuer `.stop-dot`-Wait). */
export async function warteAufKarte(page: Page): Promise<void> {
  await page.locator("canvas.maplibregl-canvas").first().waitFor({ timeout: 25_000 });
  await page.waitForResponse((r) => r.url().includes("/api/map-pins"), { timeout: 25_000 });
  /* Der Zeichenweg geht ueber `moveend` -> 250 ms Entprellung -> Quelle. */
  await page.waitForTimeout(1500);
}

/** Anzahl gezeichneter Haltestellen laut App. */
export async function haltestellenAnzahl(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __stops?: unknown[] }).__stops?.length ?? 0);
}
