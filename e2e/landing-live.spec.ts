import { test, expect } from "@playwright/test";

/*
  Die Landing Page fragt echte Abfahrten ab. Fuer den Test wird die Route
  abgefangen — kein Lauf haengt an EFA, und die Zeilen sind immer dieselben.
*/
const ANTWORT = {
  stop: "Bozen, Bahnhof Bozen",
  departures: [
    {
      line: "10A",
      product: "Bus",
      destination: "Ritten, Seilbahn",
      planned: "14:30",
      realtime: "14:32",
      punctuality: { kind: "known", delayMin: 2 },
      platform: "B",
      countdownMin: 2,
    },
    {
      line: "131",
      product: "Bus",
      destination: "Meran",
      planned: "14:35",
      realtime: null,
      punctuality: { kind: "unknown" },
      platform: null,
      countdownMin: 5,
    },
  ],
};

test("Ticker zeigt die Abfahrten inklusive Verspaetung", async ({ page }) => {
  await page.route("**/api/departures**", (route) => route.fulfill({ json: ANTWORT }));
  await page.goto("/de/landing");
  const ticker = page.getByRole("region", { name: "Live-Abfahrten" });
  await expect(ticker.getByText("10A")).toBeVisible();
  await expect(ticker.getByText("Ritten, Seilbahn")).toBeVisible();
  await expect(ticker.getByText("14:32")).toBeVisible();
  await expect(ticker.getByText("+2")).toBeVisible();
});

test("bei EFA-Ausfall stehen markierte Beispieldaten", async ({ page }) => {
  await page.route("**/api/departures**", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: "{}" }),
  );
  await page.goto("/it/landing");
  const ticker = page.getByRole("region", { name: "Partenze in tempo reale" });
  await expect(ticker.getByText("Dati di esempio")).toBeVisible();
  /* Auch ohne Daten bleibt die Karte gefuellt: drei Beispielzeilen. */
  await expect(ticker.getByRole("listitem")).toHaveCount(3);
});

test("Ringknoten oeffnet die Abfahrten des Halts und Escape schliesst sie", async ({ page }) => {
  await page.route("**/api/departures**", (route) => route.fulfill({ json: ANTWORT }));
  await page.goto("/de/landing");
  const ring = page.getByRole("group", { name: "Vorschau der Schnellwahl" });
  await ring.scrollIntoViewIfNeeded();
  await ring.getByRole("button", { name: /Bahnhof Bozen/ }).first().click();
  const vorschau = page.getByRole("dialog");
  await expect(vorschau).toBeVisible();
  await expect(vorschau.getByText("10A")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(vorschau).toBeHidden();
});

test("reduzierte Bewegung: alle Etappen stehen fertig da", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/departures**", (route) => route.fulfill({ json: ANTWORT }));
  await page.goto("/de/landing");
  const etappen = page.locator(".fp-comp__stage");
  await expect(etappen).toHaveCount(4);
  /* Fertig heißt: die mittlere Etappe ist gefahren (gefüllter Knoten der App). */
  await expect(page.locator('[data-testid="companion-node-passed"]')).toHaveCount(1);
  /* Der Push-Moment ist ohne Bewegung sofort sichtbar, nicht versteckt. */
  await expect(page.getByText("Einsteigen: Linie 10A")).toBeVisible();
});
