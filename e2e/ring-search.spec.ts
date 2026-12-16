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

/** Verlauf: Vorschlaege fuer die „+"-Kugel. */
const VERLAUF = [
  { id: "66002084", name: "Bozen, Waltherplatz", place: "Bozen", modes: "6,7" },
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
  // Start und Ziel bleiben eingekreist und haengen an einer Kette.
  await expect(ring.locator("[data-chain]")).toHaveCount(1);
  await expect(ring.locator('[data-ring-id="66000468"] button.ring-2')).toHaveCount(1);
  await expect(ring.locator('[data-ring-id="66000210"] button.ring-2')).toHaveCount(1);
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

test("Plus legt einen Favoriten an, langes Halten entfernt ihn", async ({ page }) => {
  /*
    Fuenf Plaetze am Ring: solange einer frei ist, steht dort ein Plus mit
    Vorschlaegen aus dem Verlauf. Entfernt wird per langem Halten (Minus)
    (Wunsch 17.12.).
  */
  await page.addInitScript(({ favorites, verlauf }) => {
    try {
      localStorage.setItem("sta-mbk:favorites", JSON.stringify(favorites));
      localStorage.setItem("sta-mbk:stops", JSON.stringify(verlauf));
    } catch {
      /* privater Modus */
    }
  }, { favorites: FAVS, verlauf: VERLAUF });

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  await expect(ring.locator("[data-ring-id]")).toHaveCount(3);

  await ring.getByRole("button", { name: "Favorit hinzufügen" }).click();
  await ring.getByRole("button", { name: /Waltherplatz/ }).click();
  await expect(ring.locator("[data-ring-id]")).toHaveCount(4);

  // Langes Halten zeigt das Minus, das den Favoriten wieder entfernt.
  const kreis = ring.locator('[data-ring-id="66000468"] button');
  const box = await kreis.boundingBox();
  if (!box) throw new Error("Kreis nicht gefunden");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await ring.getByRole("button", { name: /Favorit entfernen/ }).click();

  await expect(ring.locator("[data-ring-id]")).toHaveCount(3);
  await expect(ring.getByRole("button", { name: /Waltherplatz/ })).toBeVisible();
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
