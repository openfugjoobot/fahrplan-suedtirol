import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Erster Start mit „In der Nähe“ (Bozen).
 *
 * Der eigene Standort muss im SICHTBAREN Kartenstreifen zwischen Suchmaske und
 * Abfahrts-Blatt sitzen — nicht unten am Blatt. Gemeldet 13.12.: traf der
 * GPS-Fix erst nach der fertigen Karte ein, lief der Fokus mit der noch nicht
 * gemessenen Blatthöhe (Inset 0) und zog den Punkt an den unteren Rand. Der
 * Fix selbst (Punkt) war richtig, nur die Kamera zentrierte falsch.
 */
test.use({
  geolocation: { latitude: 46.4972, longitude: 11.3506, accuracy: 10 },
  permissions: ["geolocation"],
});

/** Standort erst nach `ms` liefern — so steht die Karte vor dem Fix. */
async function fixVerzoegert(page: Page, ms: number) {
  await page.addInitScript((delay) => {
    const orig = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (ok, err, opts) => {
      setTimeout(() => orig(ok, err, opts), delay);
    };
  }, ms);
}

test("eigener Punkt sitzt im Streifen, auch wenn der Fix nach der Karte kommt", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Der Fehler war mobil");

  // 6 s liegen weit über der Aufbauzeit der Karte: der Fix kommt danach.
  await fixVerzoegert(page, 6000);
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });

  await page.waitForSelector(".user-dot", { timeout: 45_000 });
  const blatt = page.locator("[data-testid='drag-sheet']").filter({ hasText: "In der Nähe" }).last();
  await expect(blatt).toBeVisible({ timeout: 45_000 });
  // Kamera-Flug (600 ms) und Nachmessung des Insets abwarten.
  await page.waitForTimeout(3000);

  const mess = await page.evaluate(() => {
    const dot = document.querySelector(".user-dot");
    const form = document.querySelector("form[data-search-form]");
    if (!dot || !form) return null;
    const dotRect = dot.getBoundingClientRect();
    const formRect = form.getBoundingClientRect();
    // Das sichtbare Blatt: dasjenige mit der obersten Kante in der unteren Hälfte.
    const sheet = [...document.querySelectorAll<HTMLElement>("[data-testid='drag-sheet']")]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.top > window.innerHeight * 0.4 && r.height > 0)
      .sort((a, b) => a.top - b.top)[0];
    return {
      dotCy: dotRect.y + dotRect.height / 2,
      stripTop: formRect.bottom,
      stripBottom: sheet ? sheet.top : window.innerHeight,
    };
  });
  expect(mess).not.toBeNull();
  if (!mess) return;

  const streifen = mess.stripBottom - mess.stripTop;
  const mitte = mess.stripTop + streifen / 2;
  /*
    Höchstens ein Drittel der Streifenhöhe daneben: der Fehler setzte den Punkt
    an den Blattrand (weit mehr), der Fix fast in die Mitte.
  */
  expect(
    Math.abs(mess.dotCy - mitte),
    `Punkt bei y=${Math.round(mess.dotCy)}, Streifenmitte bei y=${Math.round(mitte)}`,
  ).toBeLessThan(streifen / 3);
});
