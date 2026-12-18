import { expect, test } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Fahrtbegleiter ohne echte EFA: der Plan liegt wie nach einem Neustart in
 * localStorage, Verlauf und Abfahrten sind gemockt. Geprueft wird die Leiste,
 * die Korrektur, das Fortbestehen nach dem Neuladen und das Beenden.
 */

function romeNow(offsetMinutes: number): { date: string; time: string } {
  const when = new Date(Date.now() + offsetMinutes * 60_000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(when);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${value.year}-${value.month}-${value.day}`,
    time: `${value.hour}:${value.minute}`,
  };
}

const start = romeNow(30);
const end = romeNow(90);

const plan = {
  id: "e2e-plan",
  createdAt: Date.now(),
  origin: { id: "66000468", name: "Bozen, Bahnhof" },
  destination: { id: "66000210", name: "Meran, Bahnhof" },
  legs: [
    {
      index: 0,
      line: "201",
      direction: "Meran",
      product: "Bus",
      mot: "5",
      tripKey: "4711",
      lineStateless: "apb:01201: :R:26a",
      date: start.date,
      from: {
        id: "66000468",
        name: "Bozen, Bahnhof",
        planned: start.time,
        platform: "C",
        coords: "11.358386,46.496637",
      },
      to: { id: "66000210", name: "Meran, Bahnhof", planned: end.time, coords: "11.16,46.67" },
    },
  ],
  leadMinutes: 5,
  alightStopsBefore: 2,
  noticeKeys: [],
};

const state = {
  planId: plan.id,
  phase: "before-boarding",
  legIndex: 0,
  progressIndex: 0,
  lastFromDistanceM: null,
  lastToDistanceM: null,
  lastDelayMin: null,
  lastArrivalMin: null,
  sent: {},
  updatedAt: Date.now(),
  revision: 0,
};

const run = {
  destination: "Meran",
  lineName: "201",
  path: null,
  stops: [
    { id: "66000468", name: "Bozen, Bahnhof", time: start.time, delayMin: 0, platform: "C" },
    { id: "66002084", name: "Bozen, Waltherplatz", time: romeNow(40).time, delayMin: 0 },
    { id: "66000200", name: "Terlan", time: romeNow(50).time, delayMin: 0 },
    { id: "66000201", name: "Terlan, Kirche", time: romeNow(60).time, delayMin: 0 },
    { id: "66000202", name: "Siebeneich", time: romeNow(70).time, delayMin: 0 },
    { id: "66000210", name: "Meran, Bahnhof", time: end.time, delayMin: 0, coords: "11.16,46.67" },
  ],
};

test.describe("Fahrtbegleiter", () => {
  test.use({
    permissions: ["geolocation"],
    geolocation: { latitude: 46.496637, longitude: 11.358386 },
  });

  test("zeigt die Leiste, korrigiert, bleibt nach dem Neuladen und laesst sich beenden", async ({
    page,
  }) => {
    await page.addInitScript(
      ([storedPlan, storedState]) => {
        // Nur beim ersten Aufruf setzen: beim Neuladen soll der vom Begleiter
        // fortgeschriebene Zustand stehen bleiben.
        if (window.localStorage.getItem("fahrplan:companion")) return;
        window.localStorage.setItem(
          "fahrplan:companion",
          JSON.stringify({ plan: storedPlan, state: storedState }),
        );
      },
      [plan, state] as const,
    );

    await page.route("**/api/trip-run?*", (route) => route.fulfill({ json: run }));
    await page.route("**/api/departures?*", (route) =>
      route.fulfill({ json: { stop: "66000468", departures: [] } }),
    );
    await page.route("**/api/companion**", (route) => route.fulfill({ json: { ok: true } }));

    await page.goto(APP_PATH);

    const bar = page.getByTestId("companion-bar");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("Vor dem Einstieg");

    await page.getByRole("button", { name: /Fahrtbegleiter öffnen/ }).click();
    const sheet = page.getByRole("dialog", { name: "Fahrtbegleiter" });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText("Bozen, Bahnhof");
    await expect(sheet).toContainText("Meran, Bahnhof");

    await sheet.getByRole("button", { name: "Bin eingestiegen" }).click();
    await expect(bar).toContainText("Eingestiegen: 201");

    // Neuladen: der Plan kommt aus localStorage, die Phase aus dem Zustand.
    await page.reload();
    await expect(page.getByTestId("companion-bar")).toContainText("Unterwegs");

    await page.getByRole("button", { name: /Fahrtbegleiter öffnen/ }).click();
    await page
      .getByRole("dialog", { name: "Fahrtbegleiter" })
      .getByRole("button", { name: "Begleiter beenden" })
      .click();
    await expect(page.getByTestId("companion-bar")).toHaveCount(0);
    expect(
      await page.evaluate(() => window.localStorage.getItem("fahrplan:companion")),
    ).toBeNull();
  });
});
