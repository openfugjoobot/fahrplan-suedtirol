import { test, expect, type Page } from "@playwright/test";
import { APP_PATH, oeffneEinstellungen, oeffneMeldungen, schliesseEinstellungen } from "./helpers/app";
import { freieHaltestelleKlicken, warteAufKarte } from "./helpers/map";

/**
 * Zurueck-Taste der Android-Navigationsleiste (und Browser-Zurueck): schliesst
 * die oberste offene Ebene, statt die Auskunft zu verlassen bzw. die
 * installierte App zu schliessen. Der Verlaufsschritt bleibt auf derselben
 * URL — kein Reload, keine neue Route.
 *
 * Ein echter Hardware-Tastendruck laesst sich hier nicht ausloesen;
 * `history.back()` ist derselbe Schritt und feuert dasselbe `popstate`.
 */

function zurueck(page: Page): Promise<void> {
  return page.evaluate(() => window.history.back());
}

/** Marker unseres Verlaufseintrags (siehe `src/lib/backStack.ts`). */
function marker(page: Page): Promise<string | null> {
  return page.evaluate(
    () => ((window.history.state as Record<string, unknown> | null)?.["__fpBack"] as string) ?? null,
  );
}

/** Die Suche wie in den anderen Specs: zwei Halte, Enter, Liste steht. */
async function suche(page: Page) {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 30_000 });
}

test("Zurueck schliesst die Meldungen, statt die Seite zu verlassen", async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  // Bleibt nur erhalten, wenn die Seite NICHT neu geladen wird.
  await page.evaluate(() => {
    (window as unknown as { __keinReload?: boolean }).__keinReload = true;
  });
  const vorher = await page.evaluate(() => history.length);

  await oeffneMeldungen(page);
  const meldungen = page.getByRole("dialog", { name: "Meldungen" }).last();
  await expect(meldungen).toBeVisible();
  expect(await marker(page)).toBe("meldungen");
  expect(await page.evaluate(() => history.length)).toBe(vorher + 1);

  await zurueck(page);

  await expect(page.getByRole("dialog", { name: "Meldungen" })).toHaveCount(0, { timeout: 5000 });
  expect(await marker(page)).toBeNull();
  expect(page.url()).toContain(APP_PATH);
  expect(await page.evaluate(() => (window as unknown as { __keinReload?: boolean }).__keinReload)).toBe(
    true,
  );
  // Die Auskunft steht weiter: Suchmaske und Karte sind da.
  await expect(page.getByRole("combobox", { name: "Start" })).toBeVisible();
});

test("Schliessen ueber das X verbraucht genau einen Verlaufsschritt", async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);

  await oeffneMeldungen(page);
  expect(await marker(page)).toBe("meldungen");

  await page.getByRole("button", { name: "Meldungen schließen" }).click();

  // Kein toter Eintrag: der naechste Zurueck-Tipp steht wieder am Anfang.
  await expect.poll(() => marker(page)).toBeNull();
  await expect(page.getByRole("dialog", { name: "Meldungen" })).toHaveCount(0, { timeout: 5000 });
});

test("Zurueck geht Detail → Liste → Suchmaske und behaelt die Eingaben", async ({ page }) => {
  await suche(page);
  await page.evaluate(() => {
    (window as unknown as { __keinReload?: boolean }).__keinReload = true;
  });

  await page.locator("[data-sheet-row]").first().click();
  const detail = page.getByRole("dialog", { name: "Verbindungsdetails" }).last();
  await expect(detail).toBeVisible({ timeout: 15_000 });
  // Zwei Ebenen: Detail (oben) und Ergebnisliste (unten).
  expect(await marker(page)).toBe("detail");

  await zurueck(page);

  // Detail zu, Liste bleibt: genau ein Schritt.
  await expect(page.getByRole("dialog", { name: "Verbindungsdetails" })).toHaveCount(0, {
    timeout: 5000,
  });
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible();
  expect(await marker(page)).toBe("ergebnisse");

  await zurueck(page);

  // Liste zu, Suchmaske offen — mit den bisherigen Feldern.
  await expect(page.locator("[data-sheet-row]")).toHaveCount(0, { timeout: 5000 });
  await expect(page.getByRole("combobox", { name: "Start" })).toHaveValue(/Bozen/);
  await expect(page.getByRole("combobox", { name: "Ziel" })).toHaveValue(/Meran/);
  expect(page.url()).toContain(APP_PATH);
  expect(await page.evaluate(() => (window as unknown as { __keinReload?: boolean }).__keinReload)).toBe(
    true,
  );
});

test("Zurueck verlaesst die Schnellwahl, ohne die Vorliebe zu aendern", async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);

  const sheet = await oeffneEinstellungen(page);
  await sheet.getByRole("button", { name: "Suche" }).click();
  await sheet.getByRole("button", { name: "Schnellwahl" }).click();
  // Auswahl laesst das Sheet offen — erst das X zeigt die Schnellwahl.
  await schliesseEinstellungen(page);
  await expect(page.getByTestId("ring-search")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("fahrplan:search-mode"))).toBe("ring");

  await zurueck(page);

  await expect(page.locator("form[data-search-form]")).toBeVisible({ timeout: 5000 });
  // Zurueck ist ein Schritt, keine Einstellung: der Ring bleibt gespeichert.
  expect(await page.evaluate(() => localStorage.getItem("fahrplan:search-mode"))).toBe("ring");
  expect(page.url()).toContain(APP_PATH);
});

test("Zurueck schliesst das Suchfeld der Schnellwahl, nicht die Schnellwahl", async ({ page }) => {
  /*
    Das offene Suchfeld ist eine eigene Ebene (Vorgabe 22.12.). Ohne sie
    verliess Zurueck mitten im Tippen die Schnellwahl.
  */
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);

  const sheet = await oeffneEinstellungen(page);
  await sheet.getByRole("button", { name: "Suche" }).click();
  await sheet.getByRole("button", { name: "Schnellwahl" }).click();
  await schliesseEinstellungen(page);
  const ring = page.getByTestId("ring-search");
  await expect(ring).toBeVisible();

  await ring.getByRole("button", { name: "Ort suchen" }).click();
  await expect(page.getByTestId("ring-picker-menu")).toBeVisible();

  await zurueck(page);

  await expect(page.getByTestId("ring-picker-menu")).toHaveCount(0, { timeout: 5000 });
  await expect(ring).toBeVisible();
  expect(await marker(page)).toBe("ring");

  await zurueck(page);
  await expect(page.locator("form[data-search-form]")).toBeVisible({ timeout: 5000 });
});

test("Zurueck schliesst das Einstellungs-Sheet", async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);

  const sheet = await oeffneEinstellungen(page);
  expect(await marker(page)).toBe("einstellungen");

  await zurueck(page);

  await expect(sheet).toHaveCount(0, { timeout: 5000 });
  expect(await marker(page)).toBeNull();
  expect(page.url()).toContain(APP_PATH);
});

test("Zurueck geht Einstellungen: Unterseite → Uebersicht → zu", async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);

  const sheet = await oeffneEinstellungen(page);
  await sheet.getByRole("button", { name: /^Sprache/ }).click();
  await expect(sheet.getByRole("link", { name: "Deutsch" })).toBeVisible();
  expect(await marker(page)).toBe("einstellungen-bereich");

  await zurueck(page);
  await expect(sheet.getByRole("button", { name: /^Sprache/ })).toBeVisible();
  expect(await marker(page)).toBe("einstellungen");

  await zurueck(page);
  await expect(sheet).toHaveCount(0, { timeout: 5000 });
  expect(await marker(page)).toBeNull();
});

test("Zurueck schliesst das Haltestellen-Popup", async ({ page, isMobile }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);

  const ziel = await freieHaltestelleKlicken(page, isMobile);
  expect(ziel, "keine freie Haltestelle getroffen").not.toBeNull();
  await expect(page.locator(".maplibregl-popup")).toBeVisible({ timeout: 10_000 });
  expect(await marker(page)).toBe("karte-haltestelle");

  await zurueck(page);

  await expect(page.locator(".maplibregl-popup")).toHaveCount(0, { timeout: 5000 });
  expect(await marker(page)).toBeNull();
  expect(page.url()).toContain(APP_PATH);
});
