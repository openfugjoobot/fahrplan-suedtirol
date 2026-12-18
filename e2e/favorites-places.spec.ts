import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Adressen und Straßen lassen sich in BEIDEN Suchmasken als Favorit speichern
 * (Wunsch 17.12.). Die Vorschläge kommen hier aus einer festen Antwort, damit
 * der Test nicht von der Live-Suche abhängt.
 */
const PLACES = [
  { id: "streetID:28:1", name: "Neumarkt, Hauptplatz 1", place: "Neumarkt", kind: "address" },
  { id: "streetID:67::", name: "Hauptplatz", place: "Auer", kind: "street" },
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", kind: "stop", modes: "0,6,7" },
];

async function mockPlaces(page: Page) {
  await page.route("**/api/stops?*", async (route) => {
    if (route.request().url().includes("coord=")) {
      await route.fulfill({ json: { stops: [] } });
      return;
    }
    await route.fulfill({ json: { stops: PLACES } });
  });
}

async function gespeicherteFavoriten(page: Page) {
  return page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{
        id: string;
        kind?: string;
      }>;
    } catch {
      return [];
    }
  });
}

test("Suchmaske: Adresse und Strasse per Stern als Favorit speichern", async ({ page }) => {
  await mockPlaces(page);
  await page.goto(APP_PATH);
  await expect(page.locator("form[data-search-form]")).toBeVisible();

  const feld = page.getByRole("combobox", { name: "Start" });
  await feld.click();
  await feld.fill("Hauptplatz");
  await expect(page.getByRole("option").first()).toBeVisible({ timeout: 10_000 });

  const adresse = page.getByRole("option").filter({ hasText: "Neumarkt" }).first();
  await adresse.getByRole("button", { name: "Zu Favoriten hinzufügen" }).click();
  await expect(adresse.getByRole("button", { name: "Aus Favoriten entfernen" })).toBeVisible();

  const strasse = page.getByRole("option").filter({ hasText: "Auer" }).first();
  await strasse.getByRole("button", { name: "Zu Favoriten hinzufügen" }).click();

  await expect
    .poll(async () => (await gespeicherteFavoriten(page)).map((eintrag) => eintrag.kind))
    .toEqual(expect.arrayContaining(["address", "street"]));
});

test("Schnellwahl: Adresse und Strasse ueber das Plus als Favorit speichern", async ({ page }) => {
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:search-mode", "ring");
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, [
    { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,6,7" },
    { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,6,7" },
  ]);
  await mockPlaces(page);
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });

  const ring = page.getByTestId("ring-search");
  await expect(ring).toBeVisible({ timeout: 10_000 });

  await ring.getByRole("button", { name: "Favorit hinzufügen" }).click();
  const feld = ring.getByPlaceholder("Haltestelle, Adresse, Straße");
  await feld.fill("Hauptplatz");
  const adresse = ring.getByRole("option").filter({ hasText: "Neumarkt" }).first();
  await expect(adresse).toBeVisible({ timeout: 10_000 });
  await adresse.getByRole("button").first().click();

  await expect(ring.getByRole("button", { name: /Neumarkt, Hauptplatz 1/ })).toBeVisible();

  await ring.getByRole("button", { name: "Favorit hinzufügen" }).click();
  const feld2 = ring.getByPlaceholder("Haltestelle, Adresse, Straße");
  await feld2.fill("Hauptplatz");
  const strasse = ring.getByRole("option").filter({ hasText: "Auer" }).first();
  await expect(strasse).toBeVisible({ timeout: 10_000 });
  await strasse.getByRole("button").first().click();

  await expect(ring.getByRole("button", { name: /Auer, Hauptplatz/ })).toBeVisible();
  await expect
    .poll(async () => (await gespeicherteFavoriten(page)).map((eintrag) => eintrag.kind))
    .toEqual(expect.arrayContaining(["address", "street"]));
});
