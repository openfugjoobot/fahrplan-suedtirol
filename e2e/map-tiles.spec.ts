import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";
import { warteAufKarte } from "./helpers/map";

/**
 * Die Basemap kommt seit ADR 0012 aus dem eigenen PMTiles-Archiv
 * (`/tiles/alps.pmtiles`) statt von api.protomaps.com.
 *
 * Warum es diesen Test gibt: die übrigen Kartenspecs prüfen `__stops` und das
 * Popup — also Daten aus der API. Fehlt der Untergrund, sind sie trotzdem
 * grün, weil MapLibre eine leere Karte als „fertig“ meldet. Hier wird
 * stattdessen das nachgemessen, was den Untergrund ausmacht: ein
 * Range-Request mit 206.
 *
 * Der wichtigere Teil ist der zweite: der PMTiles-Client bricht ab, wenn der
 * Server auf einen Range-Request mit `200` und der vollen Datei antwortet
 * („Check that your storage backend supports HTTP Byte Serving"). Ein Host,
 * der nur 200 kann, sieht im Browser wie ein Stilfehler aus.
 */
test.describe("Basemap-Kacheln", () => {
  test("das Archiv wird per Range-Request geholt und gezeichnet", async ({ page }) => {
    const antworten: { status: number; range: string | null }[] = [];
    page.on("response", (antwort) => {
      if (!new URL(antwort.url()).pathname.endsWith("/tiles/alps.pmtiles")) return;
      antworten.push({
        status: antwort.status(),
        range: antwort.request().headers()["range"] ?? null,
      });
    });

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await warteAufKarte(page);

    await expect
      .poll(() => antworten.length, { timeout: 30_000 })
      .toBeGreaterThan(0);

    // Jede Anfrage mit 206 — ein 200 hieße: der Host kann keine Byte-Bereiche.
    for (const antwort of antworten) expect(antwort.status).toBe(206);
    expect(antworten.some((a) => a.range !== null)).toBe(true);

    // Und MapLibre hat die Kacheln auch eingebaut (nicht nur angefragt).
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const map = (window as unknown as { __map?: { areTilesLoaded?: () => boolean } }).__map;
            return map?.areTilesLoaded?.() ?? false;
          }),
        { timeout: 30_000 },
      )
      .toBe(true);
  });
});
