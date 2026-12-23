import { expect, test, type Page } from "@playwright/test";
import { APP_PATH, oeffneEinstellungen } from "./helpers/app";

/**
 * Fahrtenbuch: Bilanz und Abzeichen im Einstellungsmenue, und die Aufnahme
 * einer Fahrt, sobald der Fahrtbegleiter am Ziel ankommt. Alles lokal unter
 * `fahrplan:journey` — kein Server, keine Konten.
 */

const EMPTY = {
  version: 1,
  totalTrips: 0,
  entries: [],
  days: [],
  lines: [],
  kinds: [],
  hasTransfer: false,
  badges: [],
  lastUnlocked: null,
};

const FILLED = {
  version: 1,
  totalTrips: 6,
  entries: [
    {
      id: "plan-a",
      completedAt: 1_700_000_000_000,
      day: "2026-12-19",
      origin: "Bozen, Bahnhof",
      destination: "Meran, Bahnhof",
      lines: ["201"],
      kinds: ["bus"],
      rides: 1,
    },
    {
      id: "plan-b",
      completedAt: 1_700_000_000_000,
      day: "2026-12-18",
      origin: "Meran, Bahnhof",
      destination: "Mals, Bahnhof",
      lines: ["251", "R1"],
      kinds: ["bus", "train"],
      rides: 2,
    },
  ],
  days: ["2026-12-18", "2026-12-19"],
  lines: ["201", "251", "R1"],
  kinds: ["bus", "train"],
  hasTransfer: true,
  badges: ["trips", "transfer", "train", "bus"],
  lastUnlocked: null,
};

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

/** Eine laufende Fahrt mit Ziel Meran, Zeiten in der Zukunft. */
function ridingCompanion() {
  const start = romeNow(30);
  const end = romeNow(90);
  const from = {
    id: "66000468",
    name: "Bozen, Bahnhof",
    planned: start.time,
    platform: "C",
    coords: "11.358386,46.496637",
  };
  const to = {
    id: "66000210",
    name: "Meran, Bahnhof",
    planned: end.time,
    platform: "1",
    coords: "11.16,46.67",
  };
  const plan = {
    id: "e2e-journey",
    createdAt: Date.now(),
    origin: { id: from.id, name: from.name },
    destination: { id: to.id, name: to.name },
    legs: [
      {
        index: 0,
        line: "201",
        direction: "Meran",
        product: "Bus",
        mot: "5",
        tripKey: "4801",
        lineStateless: "apb:01201: :R:26a",
        date: start.date,
        from,
        to,
        stops: [
          from,
          {
            id: "66002084",
            name: "Bozen, Waltherplatz",
            planned: romeNow(40).time,
            coords: "11.354139,46.497877",
          },
          to,
        ],
      },
    ],
    leadMinutes: 5,
    alightStopsBefore: 2,
    noticeKeys: [],
  };
  const state = {
    planId: plan.id,
    phase: "riding",
    legIndex: 0,
    progressIndex: 1,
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
    stops: (plan.legs[0]?.stops ?? []).map((stop) => ({
      id: stop.id,
      name: stop.name,
      time: stop.planned,
      delayMin: 0,
      platform: "platform" in stop ? stop.platform : null,
      coords: "coords" in stop ? stop.coords : undefined,
    })),
  };
  return { plan, state, run };
}

async function seedRidingCompanion(
  page: Page,
  fixture: ReturnType<typeof ridingCompanion>,
) {
  await page.addInitScript(
    ([storedPlan, storedState, empty]) => {
      try {
        localStorage.clear();
        localStorage.setItem("fahrplan:journey", JSON.stringify(empty));
        localStorage.setItem(
          "fahrplan:companion",
          JSON.stringify({ plan: storedPlan, state: storedState }),
        );
      } catch {
        /* privater Modus */
      }
    },
    [fixture.plan, fixture.state, EMPTY] as const,
  );
  await page.route("**/api/trip-run?*", (route) => route.fulfill({ json: fixture.run }));
  await page.route("**/api/departures?*", (route) =>
    route.fulfill({ json: { stop: "66000468", departures: [] } }),
  );
  await page.route("**/api/companion**", (route) => route.fulfill({ json: { ok: true } }));
}

test.describe("Fahrtenbuch", () => {
  test("leerer Zustand, Schliessen mit Escape und Fokus zurueck", async ({
    page,
    isMobile,
  }) => {
    await page.addInitScript((empty) => {
      try {
        localStorage.clear();
        localStorage.setItem("fahrplan:journey", JSON.stringify(empty));
      } catch {
        /* privater Modus */
      }
    }, EMPTY);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);

    await oeffneEinstellungen(page);
    const item = page.getByRole("menuitem", { name: /Fahrtenbuch/ });
    await expect(item).toContainText("Noch leer");
    await expect(item).toHaveAttribute("aria-haspopup", "dialog");
    await item.click();

    const dialog = page.getByRole("dialog", { name: "Fahrtenbuch" });
    await expect(dialog).toContainText("Noch keine Fahrt eingetragen");
    // Solange das Blatt offen ist, sind Suchmaske und Sheets im Hintergrund aus.
    await expect(page.locator("[data-search-layer]")).toBeHidden();
    await expect(page.locator("form[data-search-form]")).toBeHidden();
    await expect(dialog).toContainText("Plane eine Verbindung und öffne sie");
    await expect(dialog.getByRole("img", { name: "Fahrt begleiten" })).toBeVisible();
    await expect(dialog).not.toContainText("Fahrt begleiten");
    await expect(dialog.getByRole("button", { name: "Jetzt planen" })).toBeVisible();
    // Ohne Fahrten keine erfundenen Zahlen.
    await expect(page.getByTestId("journey-stat-trips")).toHaveCount(0);

    // Wie Meldungen und Fahrtbegleiter liegt das Fahrtenbuch in einem DragSheet.
    const sheet = page.getByTestId("drag-sheet").filter({ has: dialog });
    await expect(sheet).toBeVisible();
    if (isMobile) {
      const handle = sheet.getByTestId("drag-handle");
      await expect(handle).toBeVisible();
      // Ziehen/Tippen am Griff wechselt die Stufe: erst peek, nochmal full.
      await handle.click();
      await expect(sheet).toHaveAttribute("data-snap", "peek");
      await handle.click();
      await expect(sheet).toHaveAttribute("data-snap", "full");
    } else {
      // Desktop: Karte in der linken Spalte (420 px), nicht zentriert.
      const box = await sheet.boundingBox();
      expect(box?.width).toBeCloseTo(420, 0);
      // Links in der Spalte (24 px Rand, kleine Rundungs-/Skalierungsabweichung).
      expect(box?.x).toBeGreaterThanOrEqual(20);
      expect(box?.x).toBeLessThan(40);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("[data-search-layer]")).toBeVisible();
    await expect(page.locator("form[data-search-form]")).toBeVisible();
    await expect(page.getByRole("button", { name: "Einstellungen" })).toBeFocused();

    // „Jetzt planen“ schliesst den Dialog und bringt die Suche mit Fokus.
    await oeffneEinstellungen(page);
    await page.getByRole("menuitem", { name: /Fahrtenbuch/ }).click();
    await page
      .getByRole("dialog", { name: "Fahrtenbuch" })
      .getByRole("button", { name: "Jetzt planen" })
      .click();
    await expect(dialog).toHaveCount(0);
    const searchField = page.locator("form[data-search-form] input").first();
    await expect(searchField).toBeVisible();
    await expect(searchField).toBeFocused();
  });

  test("zeigt Bilanz, Abzeichen und letzte Fahrten", async ({ page }) => {
    await page.addInitScript((filled) => {
      try {
        localStorage.clear();
        localStorage.setItem("fahrplan:journey", JSON.stringify(filled));
      } catch {
        /* privater Modus */
      }
    }, FILLED);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);

    await oeffneEinstellungen(page);
    const item = page.getByRole("menuitem", { name: /Fahrtenbuch/ });
    await expect(item).toContainText("6 Fahrten");
    await item.click();

    const dialog = page.getByRole("dialog", { name: "Fahrtenbuch" });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("journey-stat-trips")).toContainText("6");
    await expect(page.getByTestId("journey-stat-lines")).toContainText("3");
    // Gesamtlevel = Summe aller Abzeichen-Stufen (hier 2+1+1+1+1 = 6).
    await expect(dialog).toContainText("Gesamtlevel 1 · noch 1 bis Level 2");

    const trips = dialog.locator('[data-badge="trips"]');
    const roundTrip = dialog.locator('[data-badge="roundTrip"]');
    await expect(trips).toHaveAttribute("data-earned", "true");
    await expect(trips).toContainText("Level 2 · 6/10");
    await expect(roundTrip).toHaveAttribute("data-earned", "false");
    // Auch die frueheren Ja/Nein-Abzeichen sind Zaehler mit Ziel und Balken.
    await expect(roundTrip).toContainText("Nächstes Ziel: 1");
    await expect(dialog.locator('[data-badge] [data-level-bar]')).toHaveCount(10);

    // Nach Thema gruppiert, jedes Abzeichen mit einer Zeile dazu.
    await expect(dialog.getByRole("heading", { name: "Stufen" })).toBeVisible();
    await expect(dialog).toContainText("Jede Fahrt mit dem Begleiter zählt.");

    // Fahrten als Chips wie „Zuletzt gesucht", alle Eintraege mit eigenem X.
    await expect(dialog.getByRole("button", { name: /Fahrt entfernen/ })).toHaveCount(2);

    await expect(dialog).toContainText("Bozen, Bahnhof");
    await expect(dialog).toContainText("Mals, Bahnhof");
    await expect(dialog).toContainText("251 · R1");
  });

  test("traegt eine am Ziel angekommene Fahrt automatisch ein", async ({ page }) => {
    const fixture = ridingCompanion();
    await seedRidingCompanion(page, fixture);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const view = page.getByRole("dialog", { name: "Fahrtbegleiter" });
    await expect(view).toBeVisible({ timeout: 15_000 });

    await view.getByRole("button", { name: "Bin ausgestiegen" }).click();

    // Am Ziel erscheint die Fahrtenbuch-Bestaetigung und das erste Abzeichen.
    await expect(page.getByTestId("companion-journey")).toContainText(
      "Im Fahrtenbuch gespeichert",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("companion-journey")).toContainText("1 Fahrt");
    await expect(page.getByTestId("companion-journey")).toContainText("Fahrten-Level");

    // Derselbe Eintrag liegt lokal unter fahrplan:journey — mit Ortsnamen aus EFA.
    const stored = await page.evaluate(() => {
      const raw = localStorage.getItem("fahrplan:journey");
      return raw ? (JSON.parse(raw) as { totalTrips: number; entries: { origin: string; destination: string; lines: string[] }[] }) : null;
    });
    expect(stored?.totalTrips).toBe(1);
    expect(stored?.entries[0]).toMatchObject({
      origin: "Bozen, Bahnhof",
      destination: "Meran, Bahnhof",
      lines: ["201"],
    });

    await recognizeJourneyInSettings(page);
  });
});

async function recognizeJourneyInSettings(page: Page) {
  await oeffneEinstellungen(page);
  await expect(page.getByRole("menuitem", { name: /Fahrtenbuch/ })).toContainText("1 Fahrt");
}

async function waitForGpsFix(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        if (!navigator.geolocation) {
          resolve();
          return;
        }
        navigator.geolocation.getCurrentPosition(
          () => resolve(),
          () => resolve(),
          { timeout: 3000 },
        );
      }),
  );
  await page.waitForTimeout(300);
}

test.describe("Fahrtenbuch GPS-first", () => {
  test.use({ permissions: ["geolocation"] });

  test("GPS vorhanden, aber weit weg vom Ziel: manueller Ausstieg zaehlt nicht", async ({
    page,
  }) => {
    await page.context().setGeolocation({ latitude: 46.496637, longitude: 11.358386 });
    const fixture = ridingCompanion();
    await seedRidingCompanion(page, fixture);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const view = page.getByRole("dialog", { name: "Fahrtbegleiter" });
    await expect(view).toBeVisible({ timeout: 15_000 });
    await waitForGpsFix(page);

    await view.getByRole("button", { name: "Bin ausgestiegen" }).click();
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const raw = localStorage.getItem("fahrplan:companion");
          return raw
            ? (JSON.parse(raw) as { state?: { phase?: string } }).state?.phase ?? null
            : null;
        }),
      )
      .toBe("done");

    // Kein Fahrtenbuch-Eintrag und keine Bestaetigung am Ziel.
    await expect(page.getByTestId("companion-journey")).toHaveCount(0);
    const totalTrips = await page.evaluate(() => {
      const raw = localStorage.getItem("fahrplan:journey");
      return raw ? (JSON.parse(raw) as { totalTrips: number }).totalTrips : 0;
    });
    expect(totalTrips).toBe(0);
  });

  test("GPS am Ziel: manueller Ausstieg wird als Ankunft bestaetigt", async ({ page }) => {
    await page.context().setGeolocation({ latitude: 46.67, longitude: 11.16 });
    const fixture = ridingCompanion();
    await seedRidingCompanion(page, fixture);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const view = page.getByRole("dialog", { name: "Fahrtbegleiter" });
    await expect(view).toBeVisible({ timeout: 15_000 });
    await waitForGpsFix(page);

    await view.getByRole("button", { name: "Bin ausgestiegen" }).click();
    await expect(page.getByTestId("companion-journey")).toContainText(
      "Im Fahrtenbuch gespeichert",
      { timeout: 10_000 },
    );
    await view.getByRole("button", { name: "Fahrtbegleiter schließen" }).click();
    await recognizeJourneyInSettings(page);
  });
});
