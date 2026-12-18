import { expect, test } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Fahrtbegleiter als eigene Vollansicht: Eintrag in der Kopfzeile, Status,
 * Etappenwahl, Korrektur, Neuladen und Beenden. EFA ist gemockt, der Plan liegt
 * wie nach einem Neustart in localStorage.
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
const secondEnd = romeNow(120);

const bozen = {
  id: "66000468",
  name: "Bozen, Bahnhof",
  planned: start.time,
  platform: "C",
  coords: "11.358386,46.496637",
};
const meran = {
  id: "66000210",
  name: "Meran, Bahnhof",
  planned: end.time,
  platform: "1",
  coords: "11.16,46.67",
};
const bozenBack = {
  id: "66000468",
  name: "Bozen, Bahnhof",
  planned: secondEnd.time,
  platform: "D",
  coords: "11.358386,46.496637",
};

const stopsOne = [
  bozen,
  {
    id: "66002084",
    name: "Bozen, Waltherplatz",
    planned: romeNow(40).time,
    coords: "11.354139,46.497877",
  },
  { id: "66000200", name: "Terlan", planned: romeNow(50).time, coords: "11.24,46.54" },
  { id: "66000201", name: "Terlan, Kirche", planned: romeNow(60).time, coords: "11.25,46.545" },
  { id: "66000202", name: "Siebeneich", planned: romeNow(70).time, coords: "11.28,46.56" },
  meran,
];
const stopsTwo = [
  meran,
  { id: "66000200", name: "Terlan", planned: romeNow(100).time, coords: "11.24,46.54" },
  { id: "66000202", name: "Siebeneich", planned: romeNow(110).time, coords: "11.28,46.56" },
  bozenBack,
];

const plan = {
  id: "e2e-plan",
  createdAt: Date.now(),
  origin: { id: bozen.id, name: bozen.name },
  destination: { id: bozenBack.id, name: bozenBack.name },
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
      from: bozen,
      to: meran,
      stops: stopsOne,
    },
    {
      index: 1,
      line: "202",
      direction: "Bozen",
      product: "Bus",
      mot: "5",
      tripKey: "4712",
      lineStateless: "apb:01202: :R:26a",
      date: start.date,
      from: meran,
      to: bozenBack,
      stops: stopsTwo,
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
  stops: stopsOne.map((stop) => ({
    id: stop.id,
    name: stop.name,
    time: stop.planned,
    delayMin: 0,
    platform: "platform" in stop ? stop.platform : null,
    coords: "coords" in stop ? stop.coords : undefined,
  })),
};

test.describe("Fahrtbegleiter", () => {
  test.use({
    permissions: ["geolocation"],
    geolocation: { latitude: 46.496637, longitude: 11.358386 },
  });

  test("oeffnet die Vollansicht, korrigiert, navigiert, bleibt nach dem Neuladen und laesst sich beenden", async ({
    page,
  }, testInfo) => {
    await page.addInitScript(
      ([storedPlan, storedState]) => {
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

    // Eintrag in der Kopfzeile statt Streifen unter der Kopfzeile.
    await expect(page.getByTestId("companion-bar")).toHaveCount(0);

    /*
      Die Fahrt startet erst in ~30 Min: der Begleiter oeffnet sich NICHT
      von selbst, die App bleibt normal bedienbar.
    */
    const view = page.getByRole("dialog", { name: "Fahrtbegleiter" });
    await expect(view).toHaveCount(0);
    await page.getByRole("button", { name: /Fahrtbegleiter.*aktiv/ }).click();
    await expect(view).toBeVisible();

    // Schliessen und ueber den Kopfzeilen-Eintrag wieder oeffnen.
    await view.getByRole("button", { name: "Fahrtbegleiter schließen" }).click();
    await expect(view).toHaveCount(0);

    /*
      Nach dem Schliessen gehoert die Karte wieder der App: die Halte des
      Begleiters duerfen nicht als Verlauf stehen bleiben (gemeldet 18.12.).
    */
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const map = (window as unknown as {
            __map?: {
              getSource: (id: string) => { serialize?: () => { data?: { features?: unknown[] } } } | undefined;
            };
          }).__map;
          const data = map?.getSource("route-stops")?.serialize?.().data;
          return data?.features?.length ?? -1;
        }),
      )
      .toBe(0);

    /*
      Mobil bleibt „In der Naehe" nach dem Schliessen auf `peek`. Vorher zogen
      `backToList`/`closeDeparture` die Liste auf `full`; nach dem Oeffnen und
      Schliessen des Begleiters stand sie deshalb aufgezogen (gemeldet 18.12.).
    */
    if (testInfo.project.name === "mobile") {
      const sheet = page.getByTestId("drag-sheet").filter({ visible: true });
      await expect(sheet.first()).toHaveAttribute("data-snap", "peek");
    }

    await page.getByRole("button", { name: /Fahrtbegleiter.*aktiv/ }).click();
    await expect(view).toBeVisible();

    // Aktualisieren im Kopf, mit Zaehler („vor X s").
    await expect(view.getByRole("button", { name: "Fahrtbegleiter aktualisieren" })).toBeVisible();

    // Waehrend der Begleiter offen ist, ist die Suche darunter ausgeblendet.
    await expect(page.getByRole("combobox", { name: "Start" })).toHaveCount(0);

    if (testInfo.project.name === "mobile") {
      // Karte: Sheet geht auf peek, nicht zu; die Etappe bleibt gezoomt.
      await view.getByRole("button", { name: "Auf der Karte zeigen" }).click();
      const sheet = page.getByTestId("drag-sheet").filter({ visible: true });
      await expect(sheet).toHaveAttribute("data-snap", "peek");
      await expect(view).toBeVisible();
    }
    await expect(view).toContainText("Meran");
    await expect(view).toContainText("Abschnitt 1 von 2");
    await expect(view).toContainText("Waltherplatz");
    await expect(view).toContainText("Siebeneich");
    // In der Perlenkette steht der volle Haltestellenname.
    await expect(view.getByTestId("companion-stop-destination")).toContainText("Meran, Bahnhof");
    await expect(view.getByText("Bozen, Waltherplatz")).toBeVisible();

    // Etappenwahl: die zweite Etappe waehlen.
    await view.getByRole("button", { name: /Abschnitt 2 von 2/ }).click();
    await expect(view.getByText("Bozen", { exact: true })).toBeVisible();
    await expect(view.getByText("Waltherplatz")).toHaveCount(0);

    // Zurück auf Etappe 1 und den Einstieg bestätigen.
    await view.getByRole("button", { name: /Abschnitt 1 von 2/ }).click();
    await view.getByRole("button", { name: "Bin eingestiegen" }).click();
    await expect(view).toContainText("Unterwegs");
    await expect(view.getByTestId("companion-stop-current")).toHaveCount(1);
    // Der Zustand muss geschrieben sein, bevor neu geladen wird.
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const stored = window.localStorage.getItem("fahrplan:companion");
          return stored ? (JSON.parse(stored) as { state?: { phase?: string } }).state?.phase : null;
        }),
      )
      .toBe("riding");

    // Neuladen: der Einstieg ist bestaetigt, also laeuft die Fahrt und der
    // Begleiter oeffnet sich wieder.
    await page.reload();
    await expect(page.getByRole("dialog", { name: "Fahrtbegleiter" })).toContainText("Unterwegs", {
      timeout: 10_000,
    });

    await page
      .getByRole("dialog", { name: "Fahrtbegleiter" })
      .getByRole("button", { name: "Begleiter beenden" })
      .click();
    await expect(page.getByRole("dialog", { name: "Fahrtbegleiter" })).toHaveCount(0);
    expect(
      await page.evaluate(() => window.localStorage.getItem("fahrplan:companion")),
    ).toBeNull();

    // Ohne aktive Fahrt verschwindet der Eintrag aus der Kopfzeile.
    await expect(page.getByRole("button", { name: /Fahrtbegleiter/ })).toHaveCount(0);
  });

  test("oeffnet sich von selbst, sobald die Fahrt begonnen hat", async ({ page }) => {
    // Beginn vor 2 Minuten: der Plan liegt nicht mehr in der Zukunft.
    const started = romeNow(-2);
    const startedPlan = {
      ...plan,
      id: "e2e-started",
      legs: plan.legs.map((leg, index) =>
        index === 0
          ? { ...leg, date: started.date, from: { ...leg.from, planned: started.time } }
          : leg,
      ),
    };
    const startedState = { ...state, planId: startedPlan.id };

    await page.addInitScript(
      ([storedPlan, storedState]) => {
        window.localStorage.setItem(
          "fahrplan:companion",
          JSON.stringify({ plan: storedPlan, state: storedState }),
        );
      },
      [startedPlan, startedState] as const,
    );
    await page.route("**/api/trip-run?*", (route) => route.fulfill({ json: run }));
    await page.route("**/api/departures?*", (route) =>
      route.fulfill({ json: { stop: "66000468", departures: [] } }),
    );
    await page.route("**/api/companion**", (route) => route.fulfill({ json: { ok: true } }));

    await page.goto(APP_PATH);
    await expect(page.getByRole("dialog", { name: "Fahrtbegleiter" })).toBeVisible();
  });
});
