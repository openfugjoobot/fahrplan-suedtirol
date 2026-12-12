import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Die beiden Detail-Ansichten oeffnen unterschiedlich hoch:
 *
 * - Verbindungsdetail: `peek`, damit Karte und Linienverlauf sichtbar bleiben
 *   (Wunsch 12.12.); wer mehr lesen will, zieht am Griff.
 * - Fahrzeugverlauf: ebenfalls `peek`, damit die Karte mit dem Fahrzeug
 *   sichtbar bleibt.
 *
 * Der Verlauf oeffnete frueher ganz — nicht nur wegen `detailSnap`, sondern
 * weil derselbe Tipp, der ihn oeffnete, im frisch eingehaengten Detail ankam
 * und `raiseDetail` ausloeste. Der Test wartet deshalb kurz und prueft dann
 * die Stufe.
 */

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

test("Verbindungsdetail oeffnet klein, Karte bleibt sichtbar", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Stufen sind mobil relevant");
  await suche(page);
  await page.locator("[data-sheet-row]").first().click();
  const dialog = page.getByRole("dialog", { name: "Verbindungsdetails" }).last();
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(900);
  const blatt = page.locator("[data-testid='drag-sheet']").filter({ has: dialog }).last();
  await expect(blatt).toHaveAttribute("data-snap", "peek");

  /*
    Der eigentliche Punkt: Das Blatt liegt unten, die Karte darüber ist frei.
    Seine Oberkante muss in der unteren Bildhälfte liegen — alles darüber
    gehört der Karte und dem Linienverlauf.
  */
  const box = await blatt.boundingBox();
  expect(box).not.toBeNull();
  const viewport = page.viewportSize();
  if (box && viewport) {
    expect(box.y).toBeGreaterThan(viewport.height * 0.4);
  }
});

test("Fahrzeugverlauf oeffnet auf peek", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Stufen sind mobil relevant");
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  // Abfahrtsmodus: nur Start setzen.
  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.waitForTimeout(2500);

  /*
    Abfahrtszeilen tragen bewusst KEIN `data-sheet-row` (bei kleiner Liste
    zieht der erste Tipp das Sheet auf). Angesprochen werden sie ueber ihr
    Merkmal `data-animate-row="departure"`.
  */
  /*
    Im Abfahrtsmodus liegt die Liste bei `full`; ein Tipp auf eine Zeile zieht
    zuerst das Sheet (peek) und oeffnet beim ZWEITEN Tipp den Verlauf. Genau
    wie ein Nutzer es tut: erst antippen, dann noch einmal.
  */
  const zeile = page.locator("[data-animate-row='departure']").first();
  await expect(zeile).toBeVisible({ timeout: 30_000 });
  await zeile.click();
  await page.waitForTimeout(700);
  await zeile.click();

  await expect(page.getByRole("dialog", { name: /Verlauf|Fahrt/ }).last()).toBeVisible({ timeout: 15_000 });
  // Nach dem Oeffnen: der Tipp darf das Blatt nicht gleich aufziehen.
  await page.waitForTimeout(900);
  /*
    Genau das Blatt, das den Verlauf traegt — nicht `.last()`. Im Abfahrtsmodus
    liegt die Liste selbst in einem drag-sheet; je nach Reihenfolge im DOM ist
    `.last()` mal die Liste (full) und mal der Verlauf (peek). Der Dialog ist
    die eindeutige Klammer.
  */
  const verlaufBlatt = page
    .locator("[data-testid='drag-sheet']")
    .filter({ has: page.getByRole("dialog", { name: /Verlauf|Fahrt/ }) })
    .last();
  await expect(verlaufBlatt).toHaveAttribute("data-snap", "peek");
});
