import { test, expect, type Page } from "@playwright/test";
import { APP_PATH, mockStopSuggestions } from "./helpers/app";

/**
 * Schmale Desktop-Fenster (gemeldet 07.12., „Desktop-Ansicht" auf dem Telefon:
 * 980 CSS px). Die drei 420-px-Spalten brauchen 1332 px; darunter stand das
 * Tarif-Sheet fest bei 888 px und wurde per `max-w` auf den Rest
 * zusammengedrueckt. Der Inhalt lief darueber hinaus: rechts blieb ein
 * abgeschnittener Rahmen mit Schatten stehen, die Preise waren unlesbar.
 *
 * Jetzt: unter 1332 px gibt es nur EINE Spalte rechts der Karte — Detail bzw.
 * Tarife nehmen den Platz der Liste ein (24 px) und die Liste tritt zurueck.
 * Ab 1332 px stehen wieder Liste, Detail und Preise nebeneinander.
 */

async function preiseOeffnen(page: Page): Promise<void> {
  await mockStopSuggestions(page);
  await page.goto(APP_PATH);
  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.locator("[role=option]").first().click();
  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.locator("[role=option]").first().click();

  const rows = page.getByTestId("connection-row");
  await expect(rows.first()).toBeVisible({ timeout: 45_000 });
  await rows.first().click();
  await expect(page.getByRole("dialog", { name: "Verbindungsdetails" })).toBeVisible({ timeout: 20_000 });

  // Der Preis erscheint erst, wenn die Tarifabfrage geantwortet hat.
  const preis = page.getByTestId("detail-fare").first();
  await expect(preis).toBeVisible({ timeout: 45_000 });
  await preis.click();
  await expect(page.getByRole("dialog", { name: "Fahrpreise" })).toBeVisible({ timeout: 20_000 });
  // Eintrittsanimation abwarten, damit die Messung nicht mitten im Fade liegt.
  await page.waitForTimeout(500);
}

/** Geometrie der sichtbaren Preiskarte (die ausgeblendete Mobil-Kopie zaehlt nicht). */
async function preiskarte(page: Page) {
  return page.evaluate(() => {
    const card = [...document.querySelectorAll<HTMLElement>('section[role="dialog"][aria-label="Fahrpreise"]')].find(
      (el) => el.getBoundingClientRect().width > 0,
    );
    if (!card) return null;
    const r = card.getBoundingClientRect();

    /*
      Die Preise muessen INNERHALB der Karte enden. Bei der alten 68-px-Spalte
      lag der Betrag ausserhalb und wurde abgeschnitten.
    */
    const preise = [...card.querySelectorAll<HTMLElement>("span")]
      .filter((el) => /€/.test(el.textContent ?? ""))
      .map((el) => el.getBoundingClientRect().right);
    const preisRechts = preise.length ? Math.max(...preise) : null;

    /*
      Genau EINE Ebene (die Karte) darf einen Schatten zeichnen. Tailwinds
      `shadow-none` setzt keinen echten Schatten, sondern nur transparente
      Nulllaengen — die zaehlen hier nicht mit.
    */
    const wirftSchatten = (wert: string): boolean => {
      if (wert === "none") return false;
      const farben = wert.match(/rgba?\([^)]*\)/g) ?? [];
      return farben.some((farbe) => {
        const teile = (farbe.match(/[\d.]+/g) ?? []).map(Number);
        return teile.length < 4 || (teile[3] ?? 1) > 0;
      });
    };
    let schatten = 0;
    for (let el: HTMLElement | null = card; el && el !== document.body; el = el.parentElement) {
      if (wirftSchatten(getComputedStyle(el).boxShadow)) schatten += 1;
    }

    return {
      links: Math.round(r.left),
      rechts: Math.round(r.right),
      breite: Math.round(r.width),
      preisRechts: preisRechts == null ? null : Math.round(preisRechts),
      schatten,
      ueberlauf: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}

test.describe("Desktop-Spalten", () => {
  test("980 px: Preise ersetzen die Liste und bleiben im Fenster", async ({ page, isMobile }) => {
    test.skip(isMobile, "nur Desktop-Layout");
    await page.setViewportSize({ width: 980, height: 900 });
    await preiseOeffnen(page);

    const karte = await preiskarte(page);
    expect(karte, "die Preiskarte muss gerendert sein").not.toBeNull();
    if (!karte) return;

    /*
      24 px statt 456: unter 1332 px gibt es nur einen Platz neben der Karte.
      Dort stand vorher die Liste, jetzt das Tarif-Blatt (und davor das Detail).
    */
    expect(karte.links, "Karte beginnt am linken Rand der Spalte (24 px)").toBe(24);
    expect(karte.breite, "Karte darf nicht auf einen Streifen schrumpfen").toBeGreaterThanOrEqual(360);
    expect(karte.rechts, "Karte endet vor dem Fensterrand").toBeLessThanOrEqual(980 - 8);
    expect(karte.preisRechts, "Betraege enden innerhalb der Karte").toBeLessThanOrEqual(karte.rechts);
    expect(karte.ueberlauf, "kein horizontaler Ueberlauf").toBe(0);
    expect(karte.schatten, "nur die Karte selbst wirft einen Schatten").toBe(1);

    // Unter 1332 px ist nur EINE rechte Spalte da: Detail und Liste treten zurueck.
    await expect(page.locator('section[aria-label="Verbindungsdetails"]')).toBeHidden();
    await expect(page.getByTestId("connection-row").first()).toBeHidden();

    // Schliessen bringt das Detail zurueck (gleicher Slot, keine Luecke).
    await page.getByRole("dialog", { name: "Fahrpreise" }).getByRole("button", { name: "Schließen" }).click();
    await expect(page.getByRole("dialog", { name: "Verbindungsdetails" })).toBeVisible({ timeout: 10_000 });
  });

  test("1280 px: Karte bleibt 420 px breit, kein abgeschnittener Betrag", async ({ page, isMobile }) => {
    test.skip(isMobile, "nur Desktop-Layout");
    await page.setViewportSize({ width: 1280, height: 900 });
    await preiseOeffnen(page);

    const karte = await preiskarte(page);
    expect(karte).not.toBeNull();
    if (!karte) return;
    expect(karte.links).toBe(24);
    expect(karte.breite).toBe(420);
    expect(karte.preisRechts).toBeLessThanOrEqual(karte.rechts);
    expect(karte.ueberlauf).toBe(0);
  });

  test("1440 px: Detail und Preise stehen nebeneinander", async ({ page, isMobile }) => {
    test.skip(isMobile, "nur Desktop-Layout");
    await page.setViewportSize({ width: 1440, height: 900 });
    await preiseOeffnen(page);

    const karte = await preiskarte(page);
    expect(karte).not.toBeNull();
    if (!karte) return;
    expect(karte.links, "Preisspalte ab 1332 px bei 888").toBe(888);
    expect(karte.breite).toBe(420);
    expect(karte.rechts).toBeLessThanOrEqual(1440);
    expect(karte.schatten).toBe(1);
    await expect(page.getByRole("dialog", { name: "Verbindungsdetails" })).toBeVisible();
  });
});
