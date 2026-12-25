import { test, expect } from "@playwright/test";

/*
  Die Landing Page fragt echte Abfahrten und Verbindungen ab. Fuer den Test
  werden die Routen abgefangen — kein Lauf haengt an EFA, und die Zeilen sind
  immer dieselben.
*/
const ABFAHRTEN = {
  stop: "Bozen, Bahnhof Bozen",
  departures: [
    {
      stopName: "Bozen, Waltherplatz",
      stopId: "66000468",
      distanceMeters: 88,
      walkMinutes: 1,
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
      stopName: "Bozen, Waltherplatz",
      stopId: "66000468",
      distanceMeters: 88,
      walkMinutes: 1,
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

/** Die fuenf Demo-Halte tragen die Namen aus EFA, nicht aus der Konstante. */
const STRASSE =
  "streetID:1::22021008:-1:Drususallee:Bozen:Drususallee::Drususallee: 39100:ANY:DIVA_STREET:678149:348505:APBV:apb:0";

const NAMEN: Record<string, string> = {
  "66002084": "Bozen, Waltherplatz",
  [STRASSE]: "Bozen, Drususallee",
  "66000221": "Meran, Therme",
  "66000998": "Brixen, Bahnhof Brixen",
  "66002083": "Bozen, Rittner Seilbahn",
};

const VERBINDUNG = {
  origin: "Bozen, Waltherplatz",
  destination: "Meran, Therme",
  warnings: [],
  session: null,
  connections: [
    {
      depart: "14:30",
      arrive: "15:02",
      duration: "00:32",
      interchange: 0,
      legs: [
        {
          line: "10A",
          product: "Bus",
          destination: "Meran, Bahnhof Meran",
          durationMin: 32,
          path: "11.354139,46.497877 11.30,46.52 11.159114,46.668546",
          departure: {
            name: "Bozen, Waltherplatz",
            platform: "B",
            planned: "14:30",
            realtime: "14:30",
            punctuality: { kind: "known", delayMin: 0 },
            coords: "11.35,46.49",
            cancelled: false,
          },
          arrival: {
            name: "Meran, Therme",
            platform: null,
            planned: "15:02",
            realtime: "15:02",
            punctuality: { kind: "known", delayMin: 0 },
            coords: "11.16,46.67",
            cancelled: false,
          },
          intermediateStops: [],
        },
      ],
    },
  ],
};

async function abfahrtenAbfangen(page: import("@playwright/test").Page) {
  await page.route("**/api/departures**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    /* Die Umkreissuche des Heros fragt `coord`; die Ring-Namen fragen `stop`. */
    if (params.get("coord")) return route.fulfill({ json: ABFAHRTEN });
    const stop = params.get("stop") ?? "";
    return route.fulfill({
      json: { stop: NAMEN[stop] ?? ABFAHRTEN.stop, departures: [] },
    });
  });
}

async function verbindungenAbfangen(page: import("@playwright/test").Page) {
  await page.route("**/api/connections**", (route) => {
    const ziel = new URL(route.request().url()).searchParams.get("to");
    /* Die Kartenvorschau holt sich ihre Demo-Linie ueber dieselbe Route. */
    if (ziel !== "66000221") {
      return route.fulfill({
        json: { origin: null, destination: null, connections: [], warnings: [], session: null },
      });
    }
    return route.fulfill({ json: VERBINDUNG });
  });
}

/** Anzahl der Linien in der Kartenquelle `route` — der gezeichnete Verlauf. */
async function routeFeatures(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => {
    const map = (
      window as unknown as {
        __map?: {
          getSource: (id: string) => { _data?: { features?: unknown[] } } | undefined;
        };
      }
    ).__map;
    const data = map?.getSource("route")?._data as
      | { features?: unknown[]; geojson?: { features?: unknown[] } }
      | undefined;
    // MapLibre hält GeoJSON in `_data.geojson`; die Quell-API kann beides liefern.
    return data?.geojson?.features?.length ?? data?.features?.length ?? 0;
  });
}

async function ringBereit(page: import("@playwright/test").Page) {
  const ring = page.getByRole("region", { name: /Der Ring/ });
  /*
    Erst wenn die Tafel oben ihre Daten hat, steht die Hoehe des Hero fest.
    Sonst kann die Ringkarte zwischen Scrollen und Klick noch nachrutschen —
    auf dem Telefon lag der zweite Tipp dann neben dem Kreis.
  */
  await expect(page.getByRole("region", { name: "Live-Abfahrten" }).getByRole("status")).toHaveCount(0);
  await ring.scrollIntoViewIfNeeded();
  await expect(ring.locator(".ring-stage")).toHaveAttribute("data-layout", "ready");
  return ring;
}

test("Ticker zeigt die Abfahrten inklusive Verspaetung", async ({ page }) => {
  await page.route("**/api/departures**", (route) => route.fulfill({ json: ABFAHRTEN }));
  await page.goto("/de/landing");
  const ticker = page.getByRole("region", { name: "Live-Abfahrten" });
  await expect(ticker.getByText("10A")).toBeVisible();
  await expect(ticker.getByText("Ritten, Seilbahn")).toBeVisible();
  /*
    Die Zeile nennt die Abfahrt „um 14:32" — das Praefix gehoert zum
    vorgelesenen Text (`departures.atTime`): der Countdown darf den
    zugaenglichen Namen nicht minuetlich aendern. Seit der Ticker dieselbe
    Tafel wie die App nutzt (24.12.), stand hier noch das nackte „14:32".
  */
  await expect(ticker.getByText("um 14:32", { exact: true })).toBeVisible();
  await expect(ticker.getByText("+2")).toBeVisible();
});

test("bei EFA-Ausfall stehen markierte Beispieldaten", async ({ page }) => {
  await page.route("**/api/departures**", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: "{}" }),
  );
  await page.goto("/it/landing");
  const ticker = page.getByRole("region", { name: "Partenze in tempo reale" });
  await expect(ticker.getByText("Dati di esempio")).toBeVisible();
  /* Auch ohne Daten bleibt die Tafel gefuellt: vier Beispielzeilen in zwei Gruppen. */
  await expect(ticker.getByRole("listitem")).toHaveCount(4);
});

test("Ring: zwei Halte antippen zeigt die Verbindung", async ({ page }) => {
  await abfahrtenAbfangen(page);
  await verbindungenAbfangen(page);
  await page.goto("/de/landing");

  const ring = await ringBereit(page);
  await ring.getByRole("button", { name: /Waltherplatz/ }).first().click();
  await ring.getByRole("button", { name: /Therme/ }).first().click();

  await expect.poll(() => routeFeatures(page)).toBeGreaterThan(0);
  await expect(ring.getByRole("link", { name: /In der Auskunft öffnen/ })).toBeVisible();
});

test("Ring: Ziehen von Halt A auf Halt B sucht die Verbindung", async ({ page }) => {
  await abfahrtenAbfangen(page);
  await verbindungenAbfangen(page);
  await page.goto("/de/landing");

  const ring = await ringBereit(page);
  const von = ring.getByRole("button", { name: /Waltherplatz/ }).first();
  const nach = ring.getByRole("button", { name: /Therme/ }).first();
  const a = await von.boundingBox();
  const b = await nach.boundingBox();
  expect(a).not.toBeNull();
  expect(b).not.toBeNull();
  if (!a || !b) return;

  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await page.mouse.up();

  await expect.poll(() => routeFeatures(page)).toBeGreaterThan(0);
});

test("Ring: die Auswahl laesst sich zuruecksetzen", async ({ page }) => {
  await abfahrtenAbfangen(page);
  await verbindungenAbfangen(page);
  await page.goto("/de/landing");

  const ring = await ringBereit(page);
  await ring.getByRole("button", { name: /Waltherplatz/ }).first().click();
  await ring.getByRole("button", { name: /Therme/ }).first().click();
  await expect.poll(() => routeFeatures(page)).toBeGreaterThan(0);

  await ring.getByRole("button", { name: "Auswahl zurücksetzen" }).click();
  await expect.poll(() => routeFeatures(page)).toBe(0);
  await expect(ring.getByText(/Halt auf Halt ziehen/)).toBeVisible();
});

test("reduzierte Bewegung: alle Etappen stehen fertig da", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/departures**", (route) => route.fulfill({ json: ABFAHRTEN }));
  await page.goto("/de/landing");
  const etappen = page.locator(".fp-comp__stage");
  await expect(etappen).toHaveCount(4);
  /* Fertig heißt: die mittlere Etappe ist gefahren (gefuellter Knoten der App). */
  await expect(page.locator('[data-testid="companion-node-passed"]')).toHaveCount(1);
});
