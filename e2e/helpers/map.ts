import type { Page } from "@playwright/test";

/**
 * Haltestellen auf der MapLibre-Karte finden — fuer E2E-Klicks.
 *
 * Die Karte malt Haltestellen in WebGL; im DOM gibt es keine `.stop-dot`-Knoten
 * mehr. Die Specs suchten genau danach und liefen deshalb in einen Timeout,
 * ohne dass es auffiel (gemessen 30.10.).
 *
 * Zwei Auskuenfte gibt die Karte nach aussen:
 *
 *   `window.__stops`     alle gezeichneten Halte (ID, Name, lat/lon)
 *   `window.__stopsHit`  Anzahl der Halte im Treffer-Rechteck des letzten
 *                        Klicks — die einzige belastbare Antwort auf „lag hier
 *                        ein Halt?" Ein Popover allein sagt das nicht: ein
 *                        Fehlklick setzt einen Kartenpunkt und oeffnet die
 *                        Abfahrten-Suche.
 */

const POPUP = ".maplibregl-popup-content";

export interface Klickpunkt {
  x: number;
  y: number;
}

/** Titel des offenen Haltestellen-Popovers, falls eins offen ist. */
async function popupTitel(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector(".stop-popup__title")?.textContent?.trim() ?? null);
}

/**
 * Nach einem Fehlversuch die Karte wieder freilegen.
 *
 * `Escape` allein reicht mobil nicht: ein Fehlklick setzt einen Kartenpunkt,
 * und das Abfahrts-Sheet deckt danach den unteren Bildschirm ab. Deshalb
 * zusaetzlich „Ergebnisse schliessen", falls vorhanden.
 */
async function zuruecksetzen(page: Page, mobil: boolean): Promise<void> {
  await page.keyboard.press("Escape").catch(() => {});
  if (!mobil) return;
  const zu = page.getByRole("button", { name: /Ergebnisse schließen|Meldung schließen/ });
  if (await zu.count()) {
    await zu.first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
}

/**
 * Sucht eine anklickbare Haltestelle im freien Kartenbereich.
 *
 * Schritt 1: fester Punkt (schnell, wenn gerade einer passt).
 * Schritt 2: Raster ueber den freien Bereich, 20 px, harte Frist 20 s.
 *
 * Erfolg wird ueber `__stopsHit` erkannt, nicht ueber das Popover — siehe
 * oben. Zurueck kommt der Punkt; der Name steht im Popover.
 */
export async function freieHaltestelleKlicken(
  page: Page,
  mobil: boolean,
): Promise<{ punkt: Klickpunkt; name: string } | null> {
  const raster: Klickpunkt[] = [];
  const vonX = mobil ? 20 : 460;
  const bisX = mobil ? 360 : 1180;
  const vonY = mobil ? 200 : 140;
  const bisY = mobil ? 640 : 780;
  for (let y = vonY; y <= bisY; y += 20) {
    for (let x = vonX; x <= bisX; x += 20) raster.push({ x, y });
  }

  const frist = Date.now() + 20_000;

  for (const punkt of raster) {
    if (Date.now() > frist) return null;
    /*
      Mobil tippen, Desktop klicken: auf dem Touchscreen loest `mouse.click`
      keinen vollstaendigen Tap aus, im Desktop-Kontext ist `touchscreen`
      nicht verfuegbar (`hasTouch` false).
    */
    if (mobil) await page.touchscreen.tap(punkt.x, punkt.y).catch(() => {});
    else await page.mouse.click(punkt.x, punkt.y);
    await page.waitForTimeout(90);

    const treffer = await page.evaluate(
      () => (window as unknown as { __stopsHit?: number }).__stopsHit ?? 0,
      { timeout: 2000 } as never,
    );
    if (treffer > 0) {
      const name = await popupTitel(page);
      return { punkt, name: name ?? "" };
    }
    await zuruecksetzen(page, mobil);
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

/** Anzahl gezeichneter Haltestellen laut App (0, wenn die Karte nichts meldet). */
export async function haltestellenAnzahl(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __stops?: unknown[] }).__stops?.length ?? 0);
}

export { POPUP };
