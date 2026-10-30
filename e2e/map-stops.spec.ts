import { test, expect } from "@playwright/test";
import { haltestellenAnzahl, warteAufKarte } from "./helpers/map";

/**
 * Karte laedt Haltestellen und zeigt sie.
 *
 * History: Bis 30.10. suchte dieser Test `.stop-dot`-Knoten und klickte einen
 * davon an. Seit der MapLibre-Umstellung malt die Karte in WebGL — es gibt
 * keine DOM-Punkte mehr, der Test lief in einen Timeout, ohne dass es auffiel.
 *
 * Zwei ehrliche Wege gibt es:
 *
 * 1. Punkt anklicken und hoffen, dass er trifft. Auf Desktop ist das ein
 *    Blindflug: die Karte startet je Lauf mit anderem Ausschnitt (Install-
 *    banner, Warnbanner verschieben das Bild um 40–90 px), die Halte sind rund
 *    7 px gross, und ein Fehlklick setzt einen Kartenpunkt und oeffnet die
 *    Suche. Gemessen 30.10.: 111 Versuche, kein Treffer.
 * 2. Pruefen, was die App wirklich gezeichnet hat. Das kann sie nach aussen
 *    melden (`onStopsChange` -> `window.__stops`), und genau das prueft dieser
 *    Test.
 *
 * Der Klick selbst bleibt in `e2e/popup-*.spec.ts`; die brauchen eine Karte,
 * die auf einem festen Ausschnitt steht.
 */
test("Karte zeigt Haltestellen in Bozen", async ({ page }) => {
  await page.goto("/");
  await warteAufKarte(page);

  const anzahl = await haltestellenAnzahl(page);
  expect(anzahl).toBeGreaterThan(5);

  /* Der gezeichnete Satz traegt Name und Koordinaten — die Karte hat also
     echte EFA-Daten bekommen, nicht nur eine leere Quelle. */
  const erste = await page.evaluate(() => {
    const stops = (window as unknown as { __stops?: Array<{ name: string; lat: number; lon: number }> }).__stops;
    return stops?.[0] ?? null;
  });
  expect(erste?.name?.length ?? 0).toBeGreaterThan(0);
  expect(Number.isFinite(erste?.lat ?? NaN)).toBe(true);
});
