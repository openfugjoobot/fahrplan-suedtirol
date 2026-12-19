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

test("Erneutes Aufklappen der Suche: Ergebniswahl klappt die Maske zu und das Blatt laesst sich ganz aufziehen", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Die aufgeklappte Suchmaske gibt es nur auf dem Telefon");
  await suche(page);

  // Suchkarte wieder aufklappen (zuvor nach der Suche zugeklappt).
  const maske = page.locator("form[data-search-form]");
  const zugeklappt = await maske.boundingBox();
  expect(zugeklappt!.height).toBeLessThan(140);
  await maske.dispatchEvent("pointerdown");
  await expect
    .poll(async () => (await maske.boundingBox())?.height ?? 0)
    .toBeGreaterThan(150);

  // Erneut ein Ergebnis antippen: die Maske muss von selbst zuklappen.
  await page.locator("[data-sheet-row]").first().click();
  const dialog = page.getByRole("dialog", { name: "Verbindungsdetails" }).last();
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(async () => (await maske.boundingBox())?.height ?? 999)
    .toBeLessThan(140);

  // Und das Detail-Blatt laesst sich bis ganz nach oben ziehen.
  const blatt = page.locator("[data-testid='drag-sheet']").filter({ has: dialog }).last();
  await expect(blatt).toHaveAttribute("data-snap", "peek");
  const griff = blatt.getByTestId("drag-handle");
  const box = (await griff.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 650, { steps: 18 });
  await page.mouse.up();
  await expect(blatt).toHaveAttribute("data-snap", "full");
});

test("jede Beruehrung eines Sheets klappt die Suchmaske zu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Die aufgeklappte Suchmaske gibt es nur auf dem Telefon");
  await suche(page);
  const maske = page.locator("form[data-search-form]");

  // Suchkarte wieder aufklappen.
  await maske.dispatchEvent("pointerdown");
  await expect
    .poll(async () => (await maske.boundingBox())?.height ?? 0)
    .toBeGreaterThan(150);

  // Sheet beruehren (auch ohne Zeile zu treffen): Maske klappt zu.
  await page.locator("[data-testid='drag-sheet']").last().dispatchEvent("pointerdown");
  await expect
    .poll(async () => (await maske.boundingBox())?.height ?? 999)
    .toBeLessThan(140);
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
    Abfahrtszeilen sind normale Schaltflaechen: ein Tipp oeffnet direkt den
    Verlauf (das Sheet laesst sich jetzt an der ganzen Flaeche ziehen; ein
    Tipp auf einen Knopf zieht nicht mehr zuerst auf). Angesprochen werden sie
    ueber ihr Merkmal `data-animate-row="departure"`.
  */
  const zeile = page.locator("[data-animate-row='departure']").first();
  await expect(zeile).toBeVisible({ timeout: 30_000 });
  await zeile.click();

  await expect(page.getByRole("dialog", { name: /Verlauf|Fahrt/ }).last()).toBeVisible({ timeout: 15_000 });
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
