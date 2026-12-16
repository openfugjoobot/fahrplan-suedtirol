import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Schnellwahl: nimmt den Platz der Suchmaske ein. Umgeschaltet wird in den
 * Einstellungen (Wunsch 16.12.) — der Zustand bleibt nach dem Neuladen.
 */
const FAVS = [
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,6,7" },
  { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,6,7" },
];

async function umschalten(page: Page, ziel: "Schnellwahl" | "Suchmaske") {
  await page.getByRole("button", { name: "Einstellungen" }).click();
  // Wert und Wahl liegen jetzt wie bei den anderen Punkten: Eintrag -> Unterseite.
  await page.getByRole("menuitem", { name: "Suche" }).click();
  await page.getByRole("menuitemradio", { name: ziel }).click();
}

async function zuRing(page: Page) {
  await umschalten(page, "Schnellwahl");
  await expect(page.getByTestId("ring-search")).toBeVisible();
}

async function zuMaske(page: Page) {
  await umschalten(page, "Suchmaske");
  await expect(page.locator("form[data-search-form]")).toBeVisible();
}

test("Schnellwahl: zwei Halte antippen oeffnet die Verbindungssuche", async ({ page }) => {
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("sta-mbk:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, FAVS);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
  await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();

  // Ergebnis ist die normale Verbindungssuche.
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 45_000 });
});

test("zugeklappt: die Kreise stehen in einer Zeile und klappen wieder auf", async ({
  page,
  isMobile,
}) => {
  /*
    Zugeklappt bleibt die Schnellwahl bedienbar: die Kreise rutschen in eine
    Zeile (alle auf gleicher Hoehe), die Namen bleiben sichtbar, und der Pfeil
    klappt den Ring zurueck (Wunsch 16.12.). Zuklappen gibt es nur auf dem
    Telefon — auf dem Desktop steht die Karte immer offen.
  */
  test.skip(!isMobile, "Zuklappen gibt es nur auf dem Telefon");
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("sta-mbk:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, FAVS);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
  await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 45_000 });

  await expect(ring).toHaveAttribute("data-compact", "1");
  const kreise = ring.locator("[data-ring-id]");
  await expect(kreise).toHaveCount(3);
  // Der Name des Halts bleibt auch in der Zeile lesbar.
  await expect(ring.getByText("Bahnhof Bozen", { exact: true })).toBeVisible();
  /*
    Der Uebergang dauert einen Moment: erst wenn er durch ist, sitzen alle
    Kreise auf einer Hoehe. Deshalb warten statt einmal messen.
  */
  await expect
    .poll(async () =>
      new Set(
        await kreise.evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().y)),
        ),
      ).size,
    )
    .toBe(1);

  await ring.getByRole("button", { name: "Schnellwahl öffnen" }).click();
  await expect(ring).toHaveAttribute("data-compact", "");
  await expect(kreise).toHaveCount(3);
});

test("Schnellwahl-Zustand bleibt nach Neuladen", async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  // Start: normale Maske.
  await expect(page.locator("form[data-search-form]")).toBeVisible();

  await zuRing(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  await expect(page.getByTestId("ring-search")).toBeVisible();

  // Zurueck zur Maske — auch das bleibt erhalten.
  await zuMaske(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  await expect(page.locator("form[data-search-form]")).toBeVisible();
});
