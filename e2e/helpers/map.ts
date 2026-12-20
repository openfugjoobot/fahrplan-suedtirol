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
 *   `window.__map`    MapLibre-Objekt (u. a. `project()`)
 *
 * Siehe `src/components/map/mapHit.ts` und `useMapInstance.ts`.
 */

export interface Klickpunkt {
  x: number;
  y: number;
}

/** Wartezeit nach einem Kartenklick, bis `__hit`/das Popup nachgezogen ist. */
const KLICK_NACHLAUF_MS = 180;

/**
 * Karte steht und hat Haltestellen bekommen.
 *
 * Frueher wurde nur auf `/api/map-pins` und 1,5 s gewartet. Das ist ein
 * Zeitrennen: die Antwort ist da, aber Debounce und `setData` noch nicht.
 * Jetzt wird auf den gezeichneten Satz gewartet (`__stops`).
 */
export async function warteAufKarte(page: Page): Promise<void> {
  await page.locator("canvas.maplibregl-canvas").first().waitFor({ timeout: 25_000 });
  await page.waitForFunction(
    () => ((window as unknown as { __stops?: unknown[] }).__stops?.length ?? 0) > 0,
    undefined,
    { timeout: 30_000 },
  );
  /*
    `__stops` ist der App-Zustand; MapLibre hat die GeoJSON-Quelle erst einen
    Frame spaeter gerendert. Ohne diesen Schritt liefert
    `queryRenderedFeatures` direkt nach dem Warten noch nichts, und die
    Haltestellen-Auswahl findet keinen Kandidaten (gemessen 28.11.).
  */
  await page.waitForFunction(
    () => {
      const map = (window as unknown as {
        __map?: { queryRenderedFeatures: (options: { layers: string[] }) => unknown[] };
      }).__map;
      return Boolean(
        map && map.queryRenderedFeatures({ layers: ["stops-point", "stops-cluster"] }).length > 0,
      );
    },
    undefined,
    { timeout: 30_000 },
  );
}

/** Anzahl gezeichneter Haltestellen laut App. */
export async function haltestellenAnzahl(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __stops?: unknown[] }).__stops?.length ?? 0,
  );
}

/**
 * Klickt eine echte Haltestelle an. Der Punkt wird aus `__stops` projiziert,
 * nicht per Raster gesucht: die Halte sind rund 16 px gross, ein 16-px-Raster
 * verfehlt sie je nach Kartenausschnitt fast immer (gemessen 30.10.).
 *
 * Zurueck kommt der Klickpunkt und der Name — oder `null`, wenn keine
 * Haltestelle frei liegt bzw. der Klick sie nicht getroffen hat.
 */
export async function freieHaltestelleKlicken(
  page: Page,
  mobil: boolean,
): Promise<{ punkt: Klickpunkt; name: string } | null> {
  const kandidaten = await page.evaluate((m: boolean) => {
    const map = (window as unknown as {
      __map?: {
        project: (lngLat: [number, number]) => { x: number; y: number };
        getCanvas: () => HTMLCanvasElement;
        queryRenderedFeatures: (
          box: [[number, number], [number, number]],
          options: { layers: string[] },
        ) => unknown[];
      };
    }).__map;
    const stops = (window as unknown as {
      __stops?: Array<{ id: string; name: string; lat: number; lon: number }>;
    }).__stops ?? [];
    if (!map || stops.length === 0) return [];

    /*
      `map.project()` liefert Koordinaten relativ zur Karten-Leinwand, nicht
      relativ zum Viewport. Die Topbar schiebt die Karte nach unten — ohne
      `rect.left/top` landet der Klick ~90 px zu hoch (gemessen 28.11.).
    */
    const rect = map.getCanvas().getBoundingClientRect();

    /*
      Frei heisst: der oberste Treffer an diesem Punkt ist die Karte, und
      keine Suchmaske, kein Sheet, kein Popup und kein Scrim liegt darueber.
      Die Karte selbst ist ein <canvas> im `.maplibregl-canvas-container`.
    */
    const frei = (x: number, y: number): boolean => {
      const el = document.elementFromPoint(x, y);
      if (!el) return false;
      const aufKarte =
        el.classList.contains("maplibregl-canvas") ||
        Boolean(el.closest(".maplibregl-canvas-container"));
      if (!aufKarte) return false;
      const boxen = [
        document.querySelector("form[data-search-form]"),
        ...document.querySelectorAll("[data-testid='drag-sheet']"),
        ...document.querySelectorAll(".maplibregl-popup"),
        document.querySelector("[data-testid='overlay-scrim']"),
      ]
        .filter((node): node is Element => Boolean(node))
        .map((node) => node.getBoundingClientRect());
      return !boxen.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
    };

    const breite = window.innerWidth;
    const hoehe = window.innerHeight;
    /*
      Keine Naehe zu einem Cluster: ein Klick darauf zoomt hinein (die
      App-Reaktion), und alle folgenden, vorher projizierten Punkte waeren
      verschoben. Genau so landete der Test vorher bei 50-m-Zoom statt bei
      einem Halt (gemessen 28.11.).
    */
    const imCluster = (p: { x: number; y: number }): boolean =>
      map.queryRenderedFeatures(
        [
          [p.x - 18, p.y - 18],
          [p.x + 18, p.y + 18],
        ],
        { layers: ["stops-cluster"] },
      ).length > 0;
    const hatPunkt = (p: { x: number; y: number }): boolean =>
      map.queryRenderedFeatures(
        [
          [p.x - 2, p.y - 2],
          [p.x + 2, p.y + 2],
        ],
        { layers: ["stops-point"] },
      ).length > 0;

    return stops
      .map((stop) => {
        const lokal = map.project([stop.lon, stop.lat]);
        return { stop, lokal, punkt: { x: rect.left + lokal.x, y: rect.top + lokal.y } };
      })
      .filter(
        ({ punkt }) =>
          punkt.x > Math.max(8, rect.left) &&
          punkt.x < Math.min(breite - 8, rect.right) &&
          punkt.y > Math.max(100, rect.top) &&
          punkt.y < Math.min(hoehe - 8, rect.bottom),
      )
      .filter(({ lokal }) => hatPunkt(lokal) && !imCluster(lokal))
      .filter(({ punkt }) => frei(punkt.x, punkt.y))
      // Mobil zuerst in der unteren Haelfte, Desktop in der freien Mitte.
      .sort((a, b) =>
        m
          ? b.punkt.y - a.punkt.y
          : Math.abs(a.punkt.x - breite / 2) - Math.abs(b.punkt.x - breite / 2),
      )
      .slice(0, 12)
      .map(({ stop, punkt }) => ({ x: punkt.x, y: punkt.y, name: stop.name }));
  }, mobil);

  for (const kandidat of kandidaten) {
    await page.mouse.click(kandidat.x, kandidat.y);
    await page.waitForTimeout(KLICK_NACHLAUF_MS);
    const getroffen = await page.evaluate(() => {
      const hit = (window as unknown as { __hit?: { stops?: string[] } }).__hit;
      return Boolean(hit && (hit.stops?.length ?? 0) > 0);
    });
    if (getroffen) {
      return { punkt: { x: kandidat.x, y: kandidat.y }, name: kandidat.name };
    }
    await page.keyboard.press("Escape").catch(() => {});
  }
  return null;
}

/**
 * Sucht eine freie Kartenflaeche (ohne Suchmaske, Sheet, Popup oder Scrim).
 * Fuer „Tipp auf die Karte schliesst das Popup" und den Bedienbarkeits-Test.
 *
 * Haltestellen zaehlen ebenfalls als belegt: ein Tipp darauf ist kein Tipp auf
 * „die Karte" — er oeffnet das naechste Popup (oder zoomt in einen Cluster).
 * Genau daran scheiterte der Test, als die Karte nach dem Oeffnen eines Popups
 * richtig fokussierte und unter dem Kandidaten ein Halt lag (gemessen 12.12.).
 */
export async function freieKartenflaeche(page: Page): Promise<Klickpunkt | null> {
  return page.evaluate(() => {
    const map = (window as unknown as {
      __map?: {
        project: (lngLat: [number, number]) => { x: number; y: number };
        getCanvas: () => HTMLCanvasElement;
        queryRenderedFeatures: (
          box: [[number, number], [number, number]],
          options: { layers: string[] },
        ) => unknown[];
      };
    }).__map;

    const frei = (x: number, y: number): boolean => {
      const el = document.elementFromPoint(x, y);
      if (!el) return false;
      const aufKarte =
        el.classList.contains("maplibregl-canvas") ||
        Boolean(el.closest(".maplibregl-canvas-container"));
      if (!aufKarte) return false;
      const boxen = [
        document.querySelector("form[data-search-form]"),
        ...document.querySelectorAll("[data-testid='drag-sheet']"),
        ...document.querySelectorAll(".maplibregl-popup"),
        document.querySelector("[data-testid='overlay-scrim']"),
      ]
        .filter((node): node is Element => Boolean(node))
        .map((node) => node.getBoundingClientRect());
      if (boxen.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) return false;
      if (!map) return true;

      /* `queryRenderedFeatures` rechnet in Leinwand-Koordinaten, nicht im Viewport. */
      const rect = map.getCanvas().getBoundingClientRect();
      const lx = x - rect.left;
      const ly = y - rect.top;
      const treffer = map.queryRenderedFeatures(
        [
          [lx - 24, ly - 24],
          [lx + 24, ly + 24],
        ],
        { layers: ["stops-point", "stops-cluster"] },
      );
      return treffer.length === 0;
    };

    const breite = window.innerWidth;
    const hoehe = window.innerHeight;
    const kandidaten: Array<[number, number]> = [
      [breite - 40, hoehe / 2],
      [breite - 80, 180],
      [breite / 2, hoehe / 2],
      [breite - 30, hoehe - 120],
      [480, 150],
    ];
    // Auch schmale (mobile) Fenster absuchen — vorher begann das Raster erst
    // bei 460 px und liess auf dem Telefon nur die fuenf festen Punkte uebrig.
    for (let y = 140; y < hoehe - 80; y += 48) {
      for (let x = 20; x < breite - 20; x += 48) kandidaten.push([x, y]);
    }
    for (const [x, y] of kandidaten) {
      if (frei(x, y)) return { x, y };
    }
    return null;
  });
}


/**
 * Abstand des zuletzt angetippten Halts zur Mitte des freien Kartenfelds
 * (zwischen Suchmaske oben und Sheet unten), in Pixeln. Fuer den Nachweis,
 * dass ein Halt nach dem Zuklappen der Maske richtig zentriert steht.
 *
 * Rechnet wie `fitPadding`/`centerStop`: die Obergrenze ist `--chrome-top`
 * (viewport-relativ) minus Kopfzeilen-Versatz plus 14 px, die Untergrenze das
 * sichtbare Sheet — ohne Blatt im DOM der `peek`-Anteil (35 % der Sheet-Hoehe,
 * siehe `sheetGeometry.ts`). `project` liefert die Werte relativ zur
 * Kartenleinwand, deshalb der Abzug der Leinwand-Oberkante.
 */
export async function abstandZurMitte(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    const map = (window as unknown as {
      __map?: {
        project: (lngLat: [number, number]) => { y: number };
        getCanvas: () => HTMLCanvasElement;
      };
      __hit?: { stop?: { lat: number; lon: number } };
    }).__map;
    const stop = (window as unknown as { __hit?: { stop?: { lat: number; lon: number } } }).__hit
      ?.stop;
    if (!map || !stop) return null;

    const boxH = map.getCanvas().clientHeight;
    const chrome = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--chrome-top"),
    );
    /*
      `--chrome-top` ist viewport-relativ; die Karte beginnt erst unter der
      Kopfzeile. `project()` liefert Leinwand-Koordinaten — deshalb den
      Kopfzeilen-Versatz abziehen (sonst waere die erwartete Mitte um die halbe
      Kopfhoehe zu tief).
    */
    const canvasTop = map.getCanvas().getBoundingClientRect().top;
    const top = (Number.isFinite(chrome) ? chrome - canvasTop : 0) + 14;
    const sheet = [...document.querySelectorAll<HTMLElement>("[data-testid='drag-sheet']")].find(
      (el) => {
        if (el.getClientRects().length === 0) return false;
        const style = getComputedStyle(el);
        return style.visibility !== "hidden" && style.display !== "none";
      },
    );
    const bottomRaw = sheet
      ? Math.max(0, Math.round(window.innerHeight - sheet.getBoundingClientRect().top))
      : Math.round(Math.max(0, window.innerHeight - 108) * 0.35);
    const bottom = Math.min(bottomRaw, Math.round(boxH * 0.55));
    const stripBottom = Math.max(top + 40, boxH - bottom);
    const mitte = (top + stripBottom) / 2;
    const y = map.project([stop.lon, stop.lat]).y;
    return Math.round(Math.abs(y - mitte));
  });
}
