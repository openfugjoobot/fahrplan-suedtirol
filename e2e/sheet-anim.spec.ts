import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Alle Blaetter sollen gleich ein- und austreten. Vorher hatten nur Liste und
 * Detail die Animation (`data-sheet-state`), Filter, Fahrpreise und Meldungen
 * erschienen hart.
 */
async function hatAnimation(page: Page, testId: string) {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-sheet-state]`);
    return { state: el?.getAttribute("data-sheet-state") ?? null, testId: id };
  }, testId);
}

test("Meldungen treten ein und aus", async ({ page }) => {
  /*
    `networkidle` hing im vollen Lauf gelegentlich bis zum Test-Timeout:
    MapLibre laedt Kacheln nach, HMR haelt die Verbindung. `domcontentloaded`
    plus Wartezeit ist fuer eine reine Sheet-Animation ausreichend.
  */
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);

  await page.getByRole("button", { name: /Meldungen/ }).first().click();
  // Beim Oeffnen traegt der Wrapper den Zustand `open`.
  await expect.poll(async () => (await hatAnimation(page, "messages")).state).toBe("open");

  // Schliessen ueber den X-Knopf (Meldungen reagieren nicht auf Escape).
  // Nur der Schliessen-Knopf im Blattkopf traegt diesen Namen.
  /*
    `dispatchEvent` statt `click`: Playwrights Klick wartet, bis das Element
    „stabil" ist. Waehrend der 260-ms-Austrittsanimation bewegt es sich aber —
    der Klick kam dadurch erst zurueck, als `data-sheet-state` schon weg war.
  */
  await page
    .getByRole("button", { name: "Meldungen schließen", exact: true })
    .dispatchEvent("click");
  await page.waitForTimeout(80);
  const waehrendExit = await page.evaluate(() =>
    [...document.querySelectorAll("[data-sheet-state]")].map((el) => el.getAttribute("data-sheet-state")));
  expect(waehrendExit, "waehrend des Austritts muss `exit` gesetzt sein").toContain("exit");

  /*
    ... und ist danach weg.

    Vorher stand hier `waitForTimeout(900)` — erst 600, dann 900 ms, weil der
    Test im vollen Lauf gelegentlich kippte. Eine feste Wartezeit ist aber
    immer nur so gut wie die Maschine: schliesst man waehrend der
    260-ms-Eintrittsanimation, beginnt der Austritt spaeter, und unter Last
    verschiebt sich der Timer noch weiter. Deshalb warten, bis der Zustand da
    ist — mit Grenze, damit ein echter Haenger auffaellt.
  */
  await expect
    .poll(async () => page.evaluate(() => document.querySelectorAll("[data-sheet-state]").length), {
      timeout: 5_000,
      message: "Meldungen bleiben im Baum",
    })
    .toBe(0);
});

test("Meldungen haben einen Griff wie die anderen Blaetter", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Griff ist nur mobil sichtbar");
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  await page.getByRole("button", { name: /Meldungen/ }).first().click();
  await expect(page.getByTestId("drag-handle").first()).toBeVisible();
});
