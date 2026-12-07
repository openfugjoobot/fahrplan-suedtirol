import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Schmale Desktop-Fenster: Die Karte darf die Route nicht verlassen.
 *
 * Gemeldet 07.12.: Bei 900 px Fensterbreite standen Suchspalte (24–444) und
 * Detail (456–876) nebeneinander, der linke Kartenrand war aber fest 888 —
 * es blieben 12 px. Das Einpassen rechnete die Zoomstufe aus 12 px und schob
 * die Karte um Hunderte Kilometer nach Westen: Die Route lag bei Zu rich und
 * Mailand, geladene Haltestellen: keine (gemessen im Review).
 *
 * Jetzt gilt unter 1332 px: EINE Spalte neben der Karte, Detail ersetzt die
 * Liste, Kartenrand bei 444. Ab 1332 px bleibt alles wie gehabt.
 */

/** Grober Rahmen um Suedtirol (Bozen bis Brenner, Vinschgau bis Pustertal). */
const SUEDTIROL = { west: 10.2, east: 12.6, south: 45.5, north: 47.2 };

async function detailOeffnen(page: Page): Promise<void> {
  await page.goto(APP_PATH);
  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.locator("[role=option]").first().click();
  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.locator("[role=option]").first().click();

  const rows = page.getByTestId("connection-row");
  await expect(rows.first()).toBeVisible({ timeout: 45_000 });
  await rows.first().click();
  await expect(page.getByRole("dialog", { name: "Verbindungsdetails" })).toBeVisible({ timeout: 20_000 });
  // Kameraflug (750 ms) und Nachmessen abwarten, sonst wird der Startpunkt geprueft.
  await page.waitForTimeout(2000);
}

for (const breite of [900, 1024]) {
  test(`${breite} px: Detail offen — Karte bleibt bei der Route, Liste weicht`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "nur Desktop-Layout");
    await page.setViewportSize({ width: breite, height: 800 });
    await detailOeffnen(page);

    /*
      Nur eine Spalte neben der Karte: das Detail nimmt den Platz der Liste.
      Steht die Liste noch daneben, sind es wieder zwei Spalten und die Karte
      schrumpft auf den Rest.
    */
    await expect(page.getByTestId("connection-row").first()).toBeHidden();

    const karte = await page.evaluate(() => {
      const el = [...document.querySelectorAll<HTMLElement>('section[aria-label="Verbindungsdetails"]')].find(
        (knoten) => knoten.getBoundingClientRect().width > 0,
      );
      const r = el?.getBoundingClientRect();
      return r ? { links: Math.round(r.left), rechts: Math.round(r.right) } : null;
    });
    expect(karte, "das Detail muss sichtbar sein").not.toBeNull();
    if (!karte) return;
    expect(karte.links, "Detail beginnt am Rand der Spalte (24 px)").toBe(24);
    expect(karte.rechts, "Detail endet vor dem Fensterrand").toBeLessThanOrEqual(breite - 8);

    /*
      Der eigentliche Fehler: die Kamera. `__cam` ist der Zustand nach dem
      letzten `moveend` (Debug-Handle aus `useMapInstance`).
    */
    const cam = await page.evaluate(
      () => (window as unknown as { __cam?: { lat: number; lon: number; zoom: number } }).__cam ?? null,
    );
    expect(cam, "Karte muss einen Kamerazustand melden").not.toBeNull();
    if (!cam) return;
    const { lon, lat } = cam;
    expect(lon, `Laengengrad ${lon.toFixed(2)} liegt zu weit westlich`).toBeGreaterThan(SUEDTIROL.west);
    expect(lon, `Laengengrad ${lon.toFixed(2)} liegt zu weit oestlich`).toBeLessThan(SUEDTIROL.east);
    expect(lat, `Breitengrad ${lat.toFixed(2)} liegt ausserhalb Suedtirols`).toBeGreaterThan(SUEDTIROL.south);
    expect(lat).toBeLessThan(SUEDTIROL.north);
    /*
      Zoomstufe: Bei 900 px bleiben 450 px Karte fuer die Strecke Bozen–Meran
      (rund 30 km) — das ist etwa Stufe 11. Alles unter 9 heisst, die Karte
      steht wieder auf Provinzebene.
    */
    expect(cam.zoom, `Zoom ${cam.zoom.toFixed(2)} ist zu klein`).toBeGreaterThan(9);

    /*
      Der entscheidende Punkt: Die Route muss NEBEN der Spalte liegen, nicht
      darunter. Mit der alten Rechnung (Rand 888 bei 900 px) wurde sie in einen
      12-px-Streifen gepasst — ihre Bildschirmmitte lag dann hinter dem Detail,
      also hinter einer undurchsichtigen Flaeche.
    */
    const route = await page.evaluate(() => {
      const map = (window as unknown as { __map?: { project: (c: [number, number]) => { x: number; y: number } } }).__map;
      if (!map) return null;
      // Bozen, Bahnhof und Meran, Bahnhof — die Enden der gezeigten Verbindung.
      const a = map.project([11.3548, 46.4983]);
      const b = map.project([11.1633, 46.6689]);
      return { mitte: Math.round((a.x + b.x) / 2), a: Math.round(a.x), b: Math.round(b.x) };
    });
    expect(route, "Karte muss ihre Projektion anbieten").not.toBeNull();
    if (!route) return;
    expect(
      route.mitte,
      `Routenmitte x=${route.mitte} liegt hinter der Spalte (Kante ${karte.rechts})`,
    ).toBeGreaterThan(karte.rechts);
  });
}
