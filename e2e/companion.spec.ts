import { expect, test, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Fahrtbegleiter als eigene Vollansicht: Eintrag in der Kopfzeile, Status,
 * Etappenwahl, Korrektur, Neuladen und Beenden. EFA ist gemockt, der Plan liegt
 * wie nach einem Neustart in localStorage.
 */

/** Kamerazustand der Karte, wie ihn `MapView` nach jeder Bewegung meldet. */
function cameraZoom(page: Page): Promise<number | null> {
  return page.evaluate(
    () => (window as unknown as { __cam?: { zoom: number } }).__cam?.zoom ?? null,
  );
}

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
      Grosszuegiges Zeitlimit: die Quelle entsteht erst mit dem Kartenstil
      (Sprite und Glyphen kommen aus dem Netz), der in dev schon mal laenger
      als die 5 s der Vorgabe braucht.
    */
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const map = (window as unknown as {
              __map?: {
                getSource: (id: string) => { serialize?: () => { data?: { features?: unknown[] } } } | undefined;
              };
            }).__map;
            const data = map?.getSource("route-stops")?.serialize?.().data;
            return data?.features?.length ?? -1;
          }),
        { timeout: 30_000 },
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

    /*
      Der Standort-Knopf ist seit dem 21.12. schon vor dem Fahrtbeginn aktiv
      (Wunsch 21.12.) — frueher war er bis zum Einstieg deaktiviert. Mit
      erteilter Ortungs-Erlaubnis steht er direkt auf „an", deshalb keine
      Label-Zusicherung, sondern der Knopf selbst.
    */
    const ortung = view.getByTestId("companion-location-toggle");
    await expect(ortung).toBeEnabled();

    // Waehrend der Begleiter offen ist, ist die Suche darunter ausgeblendet.
    await expect(page.getByRole("combobox", { name: "Start" })).toHaveCount(0);

    if (testInfo.project.name === "mobile") {
      // Karte: Sheet geht auf peek, nicht zu; die Etappe bleibt gezoomt.
      await view.getByRole("button", { name: "Auf der Karte zeigen" }).click();
      const sheet = page.getByTestId("drag-sheet").filter({ visible: true });
      await expect(sheet).toHaveAttribute("data-snap", "peek");
      await expect(view).toBeVisible();

      /*
        „Auf der Karte zeigen" faehrt heran (Wunsch 25.12.): Haltestellen-Stufe
        16 statt „nur verschieben" — auch bei eingeschalteter Ortung, deren
        Folgen dafuer kurz ausgesetzt wird.
      */
      await expect.poll(() => cameraZoom(page)).toBeGreaterThanOrEqual(15);
      const zoomVorher = await cameraZoom(page);

      /*
        Das Aufziehen des Blattes zoomt die Karte im Hintergrund NICHT wieder
        heraus (gemeldet 25.12.): ein Layoutwechsel verschiebt hoechstens.
      */
      const kopf = view.getByTestId("companion-overview");
      const box = (await kopf.boundingBox())!;
      const x = box.x + Math.min(24, box.width / 4);
      const y = box.y + Math.min(24, box.height / 4);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y - 420, { steps: 16 });
      await page.mouse.up();
      await expect(sheet).toHaveAttribute("data-snap", "full");
      await page.waitForTimeout(700);
      expect(await cameraZoom(page)).toBeCloseTo(zoomVorher ?? 0, 1);

      await page.mouse.move(x, y - 380);
      await page.mouse.down();
      await page.mouse.move(x, y - 380 + 460, { steps: 16 });
      await page.mouse.up();
      await expect(sheet).toHaveAttribute("data-snap", "peek");
      await page.waitForTimeout(700);
      expect(await cameraZoom(page)).toBeCloseTo(zoomVorher ?? 0, 1);
    }
    await expect(view).toContainText("Meran");
    await expect(view).toContainText("Abschnitt 1 von 2");
    /*
      Reiseuebersicht als Schiene (wie die zuletzt gesuchten Chips): Start
      oben, Ziel unten, beide mit vollem Namen und eigener Uhrzeit. Start und
      Ziel heissen in diesem Plan gleich, deshalb zaehlen die Knoten.
    */
    const overview = view.getByTestId("companion-overview");
    await expect(overview.getByTestId("companion-overview-start")).toBeVisible();
    await expect(overview.getByTestId("companion-overview-destination")).toBeVisible();
    await expect(overview).toContainText("Bozen, Bahnhof");
    await expect(overview).toContainText(/\d{2}:\d{2}/);
    /*
      Wisch-Indikator unten: ein Punkt je Abschnitt (Wunsch 20.12.). Und der
      „Neu planen"-Knopf ist aus der Fusszeile raus — er steht nur noch in der
      Abschlusskarte am Ziel.
    */
    const legIndicator = view.getByTestId("companion-leg-indicator");
    await expect(legIndicator).toBeVisible();
    await expect(legIndicator.getByRole("button")).toHaveCount(2);
    await expect(view.getByRole("button", { name: "Neu planen" })).toHaveCount(0);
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

    /*
      Jetzt hat die Fahrt begonnen: der Standort-Knopf ist aktiv. Die
      Fangradien (Fangbereich) sind seit dem 21.12. versteckt und
      standardmaessig AUS — eingeblendet werden sie nur per langem Halten
      (550 ms) oder Doppeltipp auf den Knopf, nicht per eigenem Schalter
      (Wunsch 21.12.).
    */
    const geofenceSource = () =>
      page.evaluate(() => {
        const map = (window as unknown as {
          __map?: {
            getSource: (id: string) =>
              | { serialize?: () => { data?: { features?: Array<Record<string, unknown>> } } }
              | undefined;
          };
        }).__map;
        const data = map?.getSource("companion-geofence")?.serialize?.().data;
        const feature = data?.features?.[0];
        if (!feature) return null;
        const geometry = feature.geometry as { type?: string; coordinates?: unknown };
        return {
          type: geometry.type,
          ringPoints:
            Array.isArray(geometry.coordinates) &&
            Array.isArray(geometry.coordinates[0])
              ? geometry.coordinates[0].length
              : 0,
          active: (feature.properties as Record<string, unknown> | undefined)?.active,
          radiusM: (feature.properties as Record<string, unknown> | undefined)?.radiusM,
        };
      });

    // Standard: keine Ringe auf der Karte, auch wenn die Fahrt laeuft.
    await expect.poll(geofenceSource, { timeout: 5_000 }).toBeNull();

    // Langer Druck auf den Standort-Knopf blendet sie ein.
    const ortungKnopf = view.getByTestId("companion-location-toggle");
    const knopf = await ortungKnopf.boundingBox();
    expect(knopf).not.toBeNull();
    await page.mouse.move(knopf!.x + knopf!.width / 2, knopf!.y + knopf!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();

    await expect
      .poll(geofenceSource, { timeout: 20_000 })
      .toMatchObject({ type: "Polygon", radiusM: 60 });
    expect((await geofenceSource())?.ringPoints).toBeGreaterThan(16);

    // Der Zustand muss geschrieben sein, bevor neu geladen wird.
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const stored = window.localStorage.getItem("fahrplan:companion");
          return stored ? (JSON.parse(stored) as { state?: { phase?: string } }).state?.phase : null;
        }),
      )
      .toBe("riding");

    /*
      Neuladen: der Zustand bleibt erhalten, aber der Begleiter oeffnet sich
      NICHT mehr von selbst — die erste Meldung ist bereits verschickt.
    */
    await page.reload();
    await expect(page.getByRole("dialog", { name: "Fahrtbegleiter" })).toHaveCount(0);
    const eintrag = page.getByRole("button", { name: /Fahrtbegleiter.*aktiv/ });
    await expect(eintrag).toBeVisible();
    await eintrag.click();
    await expect(page.getByRole("dialog", { name: "Fahrtbegleiter" })).toContainText("Unterwegs");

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

  test("oeffnet sich nur bei der ersten Benachrichtigung, nicht bei jedem Neustart", async ({
    page,
  }) => {
    // Abfahrt in 3 Minuten: der Reducer loest „gleich einsteigen“ (board-soon)
    // aus — die erste Benachrichtigung dieser Fahrt.
    const soon = romeNow(3);
    const soonPlan = {
      ...plan,
      id: "e2e-soon",
      legs: plan.legs.map((leg, index) =>
        index === 0
          ? { ...leg, date: soon.date, from: { ...leg.from, planned: soon.time } }
          : leg,
      ),
    };
    const soonState = { ...state, planId: soonPlan.id };
    const soonRun = {
      ...run,
      stops: run.stops.map((stop, index) =>
        index === 0 ? { ...stop, time: soon.time } : stop,
      ),
    };

    await page.addInitScript(
      ([storedPlan, storedState]) => {
        if (window.localStorage.getItem("fahrplan:companion")) return;
        window.localStorage.setItem(
          "fahrplan:companion",
          JSON.stringify({ plan: storedPlan, state: storedState }),
        );
      },
      [soonPlan, soonState] as const,
    );
    await page.route("**/api/trip-run?*", (route) => route.fulfill({ json: soonRun }));
    await page.route("**/api/departures?*", (route) =>
      route.fulfill({ json: { stop: "66000468", departures: [] } }),
    );
    await page.route("**/api/companion**", (route) => route.fulfill({ json: { ok: true } }));

    await page.goto(APP_PATH);
    const dialog = page.getByRole("dialog", { name: "Fahrtbegleiter" });
    await expect(dialog).toBeVisible({ timeout: 10_000 });

    // Die erste Meldung steht im Zustand — ein Neustart oeffnet nichts mehr.
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const raw = window.localStorage.getItem("fahrplan:companion");
          if (!raw) return false;
          const stored = JSON.parse(raw) as { state?: { sent?: Record<string, number> } };
          return Object.keys(stored.state?.sent ?? {}).some((key) =>
            key.startsWith("e2e-soon:"),
          );
        }),
      )
      .toBe(true);

    await dialog.getByRole("button", { name: "Fahrtbegleiter schließen" }).click();
    await expect(dialog).toHaveCount(0);

    await page.reload();
    await page.waitForTimeout(1500);
    await expect(page.getByRole("dialog", { name: "Fahrtbegleiter" })).toHaveCount(0);
    // Der Eintrag in der Kopfzeile bleibt: die Fahrt laeuft weiter.
    await expect(page.getByRole("button", { name: /Fahrtbegleiter.*aktiv/ })).toBeVisible();
  });
});

/** Eigener Standort fuer die Folgen-Tests: Meran, weit weg vom Start Bozen. */
const MEIN_ORT = { latitude: 46.671, longitude: 11.159 } as const;

/**
 * Kartenmitte und Zoom aus dem Debug-Handle — `__cam` meldet beides erst nach
 * `moveend`, `__map` kennt den Stand jederzeit.
 */
function kamera(page: Page): Promise<{ lat: number; lon: number; zoom: number } | null> {
  return page.evaluate(() => {
    const map = (window as unknown as {
      __map?: { getCenter: () => { lat: number; lng: number }; getZoom: () => number };
    }).__map;
    if (!map) return null;
    const center = map.getCenter();
    return { lat: center.lat, lon: center.lng, zoom: map.getZoom() };
  });
}

/** Bildschirmposition des eigenen Standorts (WebGL: nur ueber `project`). */
function standortPunkt(page: Page): Promise<{ x: number; y: number } | null> {
  return page.evaluate(
    ([lat, lon]) => {
      const map = (window as unknown as {
        __map?: { project: (p: [number, number]) => { x: number; y: number } };
      }).__map;
      if (!map) return null;
      const p = map.project([lon, lat]);
      return { x: p.x, y: p.y };
    },
    [MEIN_ORT.latitude, MEIN_ORT.longitude] as const,
  );
}

/** Plan wie nach einem Neustart in localStorage, EFA gemockt. */
async function begleiterVorbereiten(page: Page): Promise<void> {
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
}

/**
 * Standort-Folgen: der Punkt bleibt in der Mitte, auch nach Zwei-Finger-Gesten.
 *
 * Zwei Meldungen vom 26.12.:
 * - „Der Fahrtbegleiter zentriert, wenn gestartet, und aktiviertem Button meinen
 *   Standort nicht mehr." „Auf der Karte zeigen" setzt das Folgen aus — aber nur
 *   fuer die offene Ansicht. Der Merker blieb nach dem Schliessen ueber die
 *   Zurueck-Taste stehen; wurde der Begleiter danach ueber eine Meldung
 *   geoeffnet (hier die Push-Nachricht des Service Workers, nicht der
 *   Kopfzeilen-Eintrag mit `openCompanion`), stand der Standort-Knopf auf „an",
 *   die Kamera blieb aber beim Halt.
 * - „Je mehr ich die Karte drehe (mit zwei Fingern), desto unzentrierter wird
 *   der Punkt." Drehen, Neigen und Zoom halten ihren Griffpunkt fest, nicht die
 *   Kartenmitte — und `dragend` feuert dafuer nicht.
 */
test.describe("Fahrtbegleiter — Karte folgt dem Standort", () => {
  test.use({ permissions: ["geolocation"], geolocation: MEIN_ORT });

  /** Wartet, bis der Punkt im sichtbaren Feld sitzt (erste Ortung braucht Zeit). */
  const amStandort = (page: Page) => async () => {
    const k = await kamera(page);
    return Boolean(
      k &&
        Math.abs(k.lat - MEIN_ORT.latitude) < 0.01 &&
        Math.abs(k.lon - MEIN_ORT.longitude) < 0.05,
    );
  };

  test("Zurueck schliesst, Meldung oeffnet — die Karte zieht wieder zum Standort", async ({
    page,
  }) => {
    await begleiterVorbereiten(page);
    await page.goto(APP_PATH);
    await page.getByRole("button", { name: /Fahrtbegleiter.*aktiv/ }).click();
    const view = page.getByRole("dialog", { name: "Fahrtbegleiter" });
    await expect(view).toBeVisible();
    await expect.poll(amStandort(page), { timeout: 20_000 }).toBe(true);

    // „Auf der Karte zeigen" nimmt die Kamera: hin zum Halt, nah heran.
    await view.getByRole("button", { name: "Auf der Karte zeigen" }).click();
    await expect
      .poll(async () => {
        const k = await kamera(page);
        return Boolean(k && k.zoom >= 15 && Math.abs(k.lat - 46.4966) < 0.02);
      })
      .toBe(true);

    // Schliessen ueber die Zurueck-Taste (Android-Leiste, Browser-Zurueck).
    await page.evaluate(() => window.history.back());
    await expect(view).toHaveCount(0);

    // Wieder oeffnen ueber die Push-Nachricht — der Weg geht an
    // `openCompanion` vorbei, genau der Fall, in dem der Merker stehen blieb.
    await page.evaluate(() => {
      navigator.serviceWorker.dispatchEvent(
        new MessageEvent("message", { data: { type: "push-open-companion" } }),
      );
    });
    await expect(view).toBeVisible();

    // Der Standort-Knopf ist an („aktivierter Button") — und die Karte folgt.
    await expect(view.getByTestId("companion-location-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect.poll(amStandort(page), { timeout: 20_000 }).toBe(true);
    // Folgen zoomt nicht: das Heranzoomen von „Auf der Karte zeigen" bleibt.
    expect(await cameraZoom(page)).toBeGreaterThanOrEqual(15);
  });

  test("Drehen mit zwei Fingern laesst den Punkt nicht aus der Mitte wandern", async ({
    page,
  }) => {
    await begleiterVorbereiten(page);
    await page.goto(APP_PATH);
    await page.getByRole("button", { name: /Fahrtbegleiter.*aktiv/ }).click();
    await expect(page.getByRole("dialog", { name: "Fahrtbegleiter" })).toBeVisible();
    await expect.poll(amStandort(page), { timeout: 20_000 }).toBe(true);
    // Fahrt beendet: Punkt steht still.
    await page.waitForTimeout(1500);
    const vorher = await standortPunkt(page);
    expect(vorher).not.toBeNull();

    /*
      Die Zwei-Finger-Drehung nachstellen: MapLibre dreht um den Griffpunkt
      (`around`), nicht um die Kartenmitte. Der Griff liegt hier ein Stueck
      neben dem eigenen Punkt, damit dieser aus der Mitte wandert. `duration: 0`
      loest `rotateend` sofort aus; die Messung direkt danach sieht den Stand
      VOR dem Nachziehen.
    */
    const nachDrehung = await page.evaluate(
      ([lat, lon]) => {
        const map = (window as unknown as {
          __map?: {
            getBearing: () => number;
            getCenter: () => { lat: number; lng: number };
            project: (p: [number, number]) => { x: number; y: number };
            easeTo: (options: Record<string, unknown>) => void;
          };
        }).__map;
        if (!map) throw new Error("Karte fehlt");
        map.easeTo({ bearing: 55, around: [lon + 0.03, lat + 0.02], duration: 0 });
        const p = map.project([lon, lat]);
        return { x: p.x, y: p.y, bearing: Math.round(map.getBearing()) };
      },
      [MEIN_ORT.latitude, MEIN_ORT.longitude] as const,
    );
    expect(nachDrehung.bearing).toBe(55);
    // Die Drehung hat den Punkt wirklich verschoben — sonst prueft der Test nichts.
    expect(
      Math.hypot(nachDrehung.x - vorher!.x, nachDrehung.y - vorher!.y),
    ).toBeGreaterThan(60);

    // Danach holt das Folgen den Punkt zurueck in die Mitte — ohne zu zoomen.
    const zoomVorher = await cameraZoom(page);
    await expect
      .poll(
        async () => {
          const jetzt = await standortPunkt(page);
          return jetzt
            ? Math.hypot(jetzt.x - vorher!.x, jetzt.y - vorher!.y)
            : Number.POSITIVE_INFINITY;
        },
        { timeout: 15_000 },
      )
      .toBeLessThan(24);
    expect(await cameraZoom(page)).toBeCloseTo(zoomVorher ?? 0, 1);
  });

  test("Ortung aus und wieder an holt die Karte nach „Auf der Karte zeigen“ zurueck", async ({
    page,
  }) => {
    await begleiterVorbereiten(page);
    await page.goto(APP_PATH);
    await page.getByRole("button", { name: /Fahrtbegleiter.*aktiv/ }).click();
    const view = page.getByRole("dialog", { name: "Fahrtbegleiter" });
    await expect(view).toBeVisible();
    await expect.poll(amStandort(page), { timeout: 20_000 }).toBe(true);

    // „Auf der Karte zeigen" nimmt die Kamera: hin zum Halt, folgen aus.
    await view.getByRole("button", { name: "Auf der Karte zeigen" }).click();
    await expect
      .poll(async () => {
        const k = await kamera(page);
        return Boolean(k && k.zoom >= 15 && Math.abs(k.lat - 46.4966) < 0.02);
      })
      .toBe(true);

    /*
      Der Standort-Knopf des Begleiters schaltet „Ortung und Kartenfolgen".
      Aus und wieder an muss das Folgen zurueckholen — sonst blieb der Merker
      von „Auf der Karte zeigen" stehen und der Knopf war an, ohne zu ziehen
      (gemeldet 26.12.: „Auch wenn ich den Button deaktiviere und wieder
      aktiviere").
    */
    const ortung = view.getByTestId("companion-location-toggle");
    await ortung.click();
    await expect(ortung).toHaveAttribute("aria-pressed", "false");
    /*
      Mehr als `GEOFENCE_DOUBLE_TAP_MS` (450 ms) dazwischen: zwei Tipps kurz
      hintereinander sind die versteckte Geste fuer die Fangradien und nehmen
      den ersten Tipp zurueck.
    */
    await page.waitForTimeout(700);
    await ortung.click();
    await expect(ortung).toHaveAttribute("aria-pressed", "true");

    await expect.poll(amStandort(page), { timeout: 20_000 }).toBe(true);
  });
});
