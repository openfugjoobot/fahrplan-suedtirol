import { expect, test } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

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
  badges: ["first", "five", "transfer", "train", "bus"],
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

test.describe("Fahrtenbuch", () => {
  test("leerer Zustand, Schliessen mit Escape und Fokus zurueck", async ({ page }) => {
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

    await page.getByRole("button", { name: "Einstellungen" }).click();
    const item = page.getByRole("menuitem", { name: /Fahrtenbuch/ });
    await expect(item).toContainText("Noch leer");
    await expect(item).toHaveAttribute("aria-haspopup", "dialog");
    await item.click();

    const dialog = page.getByRole("dialog", { name: "Fahrtenbuch" });
    await expect(dialog).toContainText("Noch keine Fahrt eingetragen");
    // Ohne Fahrten keine erfundenen Zahlen.
    await expect(page.getByTestId("journey-stat-trips")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Einstellungen" })).toBeFocused();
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

    await page.getByRole("button", { name: "Einstellungen" }).click();
    const item = page.getByRole("menuitem", { name: /Fahrtenbuch/ });
    await expect(item).toContainText("6 Fahrten");
    await item.click();

    const dialog = page.getByRole("dialog", { name: "Fahrtenbuch" });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("journey-stat-trips")).toContainText("6");
    await expect(page.getByTestId("journey-stat-lines")).toContainText("3");

    const first = dialog.locator('[data-badge="first"]');
    const ten = dialog.locator('[data-badge="ten"]');
    await expect(first).toHaveAttribute("data-earned", "true");
    await expect(first).toContainText("Erreicht");
    await expect(ten).toHaveAttribute("data-earned", "false");
    await expect(ten).toContainText("Noch offen");

    await expect(dialog).toContainText("Bozen, Bahnhof");
    await expect(dialog).toContainText("Mals, Bahnhof");
    await expect(dialog).toContainText("251 · R1");
  });

  test("traegt eine am Ziel angekommene Fahrt automatisch ein", async ({ page }) => {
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
      stops: plan.legs[0].stops.map((stop) => ({
        id: stop.id,
        name: stop.name,
        time: stop.planned,
        delayMin: 0,
        platform: "platform" in stop ? stop.platform : null,
        coords: "coords" in stop ? stop.coords : undefined,
      })),
    };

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
      [plan, state, EMPTY] as const,
    );
    await page.route("**/api/trip-run?*", (route) => route.fulfill({ json: run }));
    await page.route("**/api/departures?*", (route) =>
      route.fulfill({ json: { stop: "66000468", departures: [] } }),
    );
    await page.route("**/api/companion**", (route) => route.fulfill({ json: { ok: true } }));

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
    await expect(page.getByTestId("companion-journey")).toContainText("Erste Fahrt");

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

    // Und im Einstellungsmenue steht die Fahrt.
    await view.getByRole("button", { name: "Fahrtbegleiter schließen" }).click();
    await page.getByRole("button", { name: "Einstellungen" }).click();
    await expect(page.getByRole("menuitem", { name: /Fahrtenbuch/ })).toContainText("1 Fahrt");
  });
});
