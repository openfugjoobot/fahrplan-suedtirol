import { test, expect, type Page } from "@playwright/test";
import { APP_PATH, oeffneEinstellungen, schliesseEinstellungen } from "./helpers/app";
import { warteAufKarte } from "./helpers/map";

async function wischen(page: Page, from: { x: number; y: number }, dx: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y, { steps: 10 });
  await page.mouse.up();
}

const FAVS = [
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,6,7" },
  { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,6,7" },
];

async function umschalten(page: Page, ziel: "Schnellwahl" | "Suchmaske") {
  const sheet = await oeffneEinstellungen(page);
  await sheet.getByRole("button", { name: "Suche" }).click();
  await sheet.getByRole("button", { name: ziel }).click();
  await schliesseEinstellungen(page);
}

/**
 * Die beiden Suchkarten (Maske und Schnellwahl-Ring) und ihr Verhalten beim
 * Aufklappen von Uhrzeit/Filtern.
 *
 * - Uhrzeit oder Filter offen: die Sheets unten treten ganz weg, damit die
 *   Karte den Platz hat. Beim Zuklappen kommen sie zurueck.
 *
 * Der Wechsel per Doppelklick auf eine leere Stelle steht in den
 * Unit-Tests (`SearchSheet.test`, `RingSearch.test`) — hier ist nur die
 * echte Browser-Integration der Sheet-Ausblendung geprueft.
 */
test.describe("Suchkarte", () => {
  test("Filter offen: die Sheets unten treten weg", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Ausblenden gibt es nur auf dem Telefon");
    await page.goto(APP_PATH);
    const boxes = page.locator("input[role=combobox]");

    await boxes.first().click();
    await boxes.first().fill("Bozen Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.getByRole("option").first().click();
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.getByRole("option").first().click();

    const zeilen = page.getByTestId("connection-row");
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });

    // Nach der Suche ist die Maske zugeklappt: erst wieder aufklappen.
    await page.locator("form[data-search-form]").click({ position: { x: 6, y: 6 } });
    const filter = page.getByRole("button", { name: /^Filter/ });
    await filter.click();

    // Filterblatt steht, Trefferliste ist weg (nicht nur klein).
    await expect(page.getByText("Verbindungsart")).toBeVisible();
    await expect(zeilen.first()).toBeHidden();

    await filter.click();
    await expect(zeilen.first()).toBeVisible();
  });

  test("Swipe und Indikator wechseln die aufgeklappten Suchmasken", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Swipe gibt es auf dem Telefon");
    await page.addInitScript((favorites) => {
      try {
        localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
        // Kein „In der Nähe“-Sheet beim Start: die Karte bleibt unten frei.
        localStorage.setItem("fahrplan:nearby-on-start", "0");
      } catch {
        /* privater Modus */
      }
    }, [
      { id: "66000468", name: "Bahnhof Bozen", place: "Bozen" },
      { id: "66000210", name: "Bahnhof Meran", place: "Meran" },
    ]);
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    await warteAufKarte(page);

    const maske = page.locator("form[data-search-form]");
    const ring = page.getByTestId("ring-search");
    const indicator = page.getByTestId("search-mode-indicator");

    // Aufgeklappt: Indikator mit zwei Punkten ist da.
    await maske.dispatchEvent("pointerdown");
    await expect(indicator).toBeVisible();
    await expect(indicator.getByRole("button")).toHaveCount(2);
    await expect(indicator.getByRole("button", { name: "Suchmaske" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Swipe nach links auf leerer Flaeche: weiter zur Schnellwahl.
    const ueberschrift = maske.locator("p", { hasText: /Favoriten/i }).first();
    const kopf = (await ueberschrift.boundingBox())!;
    await wischen(page, { x: kopf.x + kopf.width - 8, y: kopf.y + kopf.height / 2 }, -120);
    await expect(ring).toBeVisible();
    await expect(page.locator('[data-mode="ring"]')).toHaveAttribute("data-dir", "left");
    await expect(indicator.getByRole("button", { name: "Schnellwahl" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Swipe nach rechts auf leerer Flaeche der Schnellwahl: zurueck zur Maske.
    const ringBox = (await page.locator("[data-search-card]").boundingBox())!;
    await wischen(page, { x: ringBox.x + 14, y: ringBox.y + 12 }, 120);
    await expect(maske).toBeVisible();
    await expect(page.locator('[data-mode="mask"]')).toHaveAttribute("data-dir", "right");

    // Indikatorpunkt anklicken wechselt ebenfalls.
    await indicator.getByRole("button", { name: "Schnellwahl" }).click();
    await expect(ring).toBeVisible();

    // Doppelklick auf leere Flaeche wechselt weiterhin zurueck.
    const ringBox2 = (await page.locator("[data-search-card]").boundingBox())!;
    await page.mouse.dblclick(ringBox2.x + 14, ringBox2.y + 12);
    await expect(maske).toBeVisible();

    // Zugeklappt: kein Indikator und kein Swipe-Wechsel.
    await page.mouse.click(180, 700);
    await page.waitForTimeout(400);
    await expect(indicator).toBeHidden();
    const box = (await maske.boundingBox())!;
    await wischen(page, { x: box.x + box.width - 8, y: box.y + 8 }, -120);
    await expect(maske).toBeVisible();
    await expect(ring).toBeHidden();
  });

  test("Wechsel zur Schnellwahl setzt die laufende Suche zurueck", async ({ page }) => {
    await page.goto(APP_PATH);
    const boxes = page.locator("input[role=combobox]");

    await boxes.first().click();
    await boxes.first().fill("Boz");
    await page.waitForSelector("[role=option]");
    await page.getByRole("option").first().click();
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.getByRole("option").first().click();

    const zeilen = page.getByTestId("connection-row");
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });

    await umschalten(page, "Schnellwahl");
    const ring = page.getByTestId("ring-search");
    await expect(ring).toBeVisible();
    // Suche und Ergebnis sind geschlossen, die Schnellwahl steht ohne Kette da.
    await expect(zeilen.first()).toBeHidden();
    await expect(ring.locator("[data-chain]")).toHaveCount(0);

    // Auch die Felder der Maske sind geleert.
    await umschalten(page, "Suchmaske");
    await expect(boxes.first()).toHaveValue("");
    await expect(boxes.nth(1)).toHaveValue("");
  });

  test("grosse Schrift: die Filterleiste bleibt in einer Zeile", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Schmale Bildschirme gibt es mobil");
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(() => {
      localStorage.setItem("fahrplan:text-size", "large");
    });
    await page.goto(APP_PATH);

    const zeile = async (wurzel: string) =>
      page.evaluate((selector) => {
        const root = document.querySelector(selector);
        if (!root) return null;
        const buttons = [...root.querySelectorAll("button")].filter((button) => {
          const name = button.getAttribute("aria-label") ?? "";
          return (
            ["Bus", "Zug", "Seilbahn"].includes(name) ||
            name.startsWith("Filter") ||
            (button.getAttribute("aria-expanded") !== null &&
              (button.textContent ?? "").includes("jetzt"))
          );
        });
        const centers = buttons.map((button) => {
          const box = button.getBoundingClientRect();
          return Math.round(box.top + box.height / 2);
        });
        const filter = buttons.find((button) =>
          (button.getAttribute("aria-label") ?? "").startsWith("Filter"),
        );
        const card = root.getBoundingClientRect();
        return {
          count: buttons.length,
          span: Math.max(...centers) - Math.min(...centers),
          filterRight: filter?.getBoundingClientRect().right ?? Infinity,
          cardRight: card.right,
        };
      }, wurzel);

    // Suchmaske: erst aufklappen, damit die Leiste sichtbar ist.
    await page.locator("form[data-search-form]").click({ position: { x: 20, y: 20 } });
    await expect(page.getByRole("button", { name: /^Filter/ })).toBeVisible();
    const maske = await zeile("form[data-search-form]");
    expect(maske?.count).toBe(5);
    expect(maske?.span).toBeLessThanOrEqual(1);
    expect(maske!.filterRight).toBeLessThanOrEqual(maske!.cardRight + 0.5);

    // Schnellwahl: dieselbe Leiste, ebenfalls in einer Zeile.
    await umschalten(page, "Schnellwahl");
    await expect(page.getByTestId("ring-search")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Filter/ })).toBeVisible();
    const schnellwahl = await zeile("[data-search-card]");
    expect(schnellwahl?.count).toBe(5);
    expect(schnellwahl?.span).toBeLessThanOrEqual(1);
    expect(schnellwahl!.filterRight).toBeLessThanOrEqual(schnellwahl!.cardRight + 0.5);
  });

  test("Filterblock bleibt sichtbar und scrollt bei kleiner Hoehe", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Schmale Bildschirme gibt es mobil");
    await page.setViewportSize({ width: 360, height: 640 });
    await page.addInitScript(() => {
      localStorage.setItem("fahrplan:text-size", "large");
      localStorage.setItem("fahrplan:search-mode", "ring");
    });
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const ring = page.getByTestId("ring-search");
    await expect(ring).toBeVisible({ timeout: 10_000 });
    // Mobil startet die Schnellwahl zugeklappt: freie Flaeche tippen.
    await ring.click({ position: { x: 8, y: 8 } });
    await page.getByRole("button", { name: /^Filter/ }).click();

    const info = await page.evaluate(() => {
      const label = [...document.querySelectorAll("p")].find(
        (p) => p.textContent === "Verbindungsart",
      );
      let block: HTMLElement | null = label instanceof HTMLElement ? label : null;
      while (block && !block.className.includes("overflow-y-auto")) {
        block = block.parentElement;
      }
      if (!block) return null;
      const box = block.getBoundingClientRect();
      block.scrollTop = 40;
      return {
        canScroll: block.scrollHeight > block.clientHeight,
        top: box.top,
        bottom: box.bottom,
        scrollTop: block.scrollTop,
        vh: innerHeight,
      };
    });
    expect(info).not.toBeNull();
    expect(info!.canScroll).toBe(true);
    expect(info!.scrollTop).toBeGreaterThan(0);
    expect(info!.bottom).toBeLessThanOrEqual(info!.vh);
  });

  /*
    Suchmaske (nicht Schnellwahl): der Filterblock hatte einen festen Deckel
    von 25 vh — auf dem Telefon kleiner als der Inhalt, deshalb lag
    „zurücksetzen" bei jedem Oeffnen unter der Falz (gemeldet 25.12.).
    Jetzt gibt die Karte ihren Restplatz weiter: kein eigener Scroller, solange
    der Platz reicht, und die Karte endet nie unterhalb des Bildschirms.
  */
  test("Maske: Filter braucht keinen eigenen Scroller und bleibt im Bild", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Schmale Bildschirme gibt es mobil");
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(([favorites, history]) => {
      try {
        localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
        localStorage.setItem("fahrplan:history", JSON.stringify(history));
        localStorage.setItem("fahrplan:search-mode", "mask");
      } catch {
        /* privater Modus */
      }
    }, [
      [
        { id: "66000468", name: "Bahnhof Bozen", place: "Bozen" },
        { id: "66000210", name: "Bahnhof Meran", place: "Meran" },
      ],
      [
        {
          from: { id: "66000468", name: "Bahnhof Bozen", place: "Bozen" },
          to: { id: "66000210", name: "Bahnhof Meran", place: "Meran" },
          at: Date.now(),
        },
      ],
    ]);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const form = page.locator("form[data-search-form]");
    await expect(form).toBeVisible({ timeout: 10_000 });
    /*
      Erst wenn die Favoriten im Baum stehen, ist die Maske hydratisiert (sie
      kommt aus dem Speicher erst nach dem Mounten) — ein Tipp davor liefe ins
      Leere. `attached`, nicht `visible`: zugeklappt ist der Zusatzinhalt 0 px
      hoch.
    */
    await page
      .getByRole("button", { name: /Bahnhof Bozen aus Favoriten entfernen/ })
      .waitFor({ state: "attached", timeout: 10_000 });
    // Mobil startet die Maske zugeklappt: leere Stelle antippen.
    await form.click({ position: { x: 6, y: 6 } });
    await page.getByRole("button", { name: /^Filter/ }).click();
    await expect(page.getByText("Verbindungsart")).toBeVisible();

    const messen = () =>
      page.evaluate(() => {
        const label = [...document.querySelectorAll("p")].find(
          (p) => p.textContent === "Verbindungsart",
        );
        let block: HTMLElement | null = label instanceof HTMLElement ? label : null;
        while (block && !block.className.includes("overflow-y-auto")) {
          block = block.parentElement;
        }
        const panel = document.querySelector("[data-testid='search-panel']");
        const reset = document.querySelector("button[aria-label='zurücksetzen']");
        return {
          canScroll: block ? block.scrollHeight > block.clientHeight + 1 : null,
          cardBottom: panel ? panel.getBoundingClientRect().bottom : null,
          resetBottom: reset ? reset.getBoundingClientRect().bottom : null,
          vh: innerHeight,
        };
      });

    const gross = await messen();
    // Genug Platz: der Filter passt vollstaendig, kein eigener Scroller.
    expect(gross.canScroll).toBe(false);
    expect(gross.resetBottom).toBeLessThanOrEqual(gross.vh);

    // Kurzes Geraet: es darf eng werden, aber nichts darf aus dem Bild laufen
    // und der Zuruecksetzen-Knopf bleibt ohne Scrollen erreichbar.
    await page.setViewportSize({ width: 360, height: 568 });
    await expect(page.getByText("Verbindungsart")).toBeVisible();
    const klein = await messen();
    expect(klein.cardBottom).toBeLessThanOrEqual(klein.vh);
    expect(klein.resetBottom).toBeLessThanOrEqual(klein.vh);
    await expect(page.getByRole("button", { name: /zurücksetzen/i })).toBeInViewport();
  });

  test("Uhrzeit in der Schnellwahl: neue Suche, Feld klappt wieder zu", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Aufklappen/Zuklappen gibt es mobil");
    await page.addInitScript((favorites) => {
      try {
        localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
        localStorage.setItem("fahrplan:search-mode", "ring");
      } catch {
        /* privater Modus */
      }
    }, FAVS);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const ring = page.getByTestId("ring-search");
    await expect(ring).toBeVisible();
    await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
    await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();

    const zeilen = page.getByTestId("connection-row");
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });

    // Nach der Suche ist die Schnellwahl zugeklappt: freie Flaeche antippen
    // klappt sie wieder auf.
    await ring.click({ position: { x: 8, y: 8 } });
    const uhr = page.getByRole("button", { name: /Abfahrtszeit wählen/ });
    await uhr.click();
    await expect(uhr).toHaveAttribute("aria-expanded", "true");
    // Feld offen: die Trefferliste tritt weg (Karte braucht den Platz).
    await expect(zeilen.first()).toBeHidden();

    // Uhrzeit aendern loest eine neue Suche aus ...
    const anfrage = page.waitForRequest(
      (request) => request.url().includes("/api/connections") && request.url().includes("time=1830"),
      { timeout: 45_000 },
    );
    await page.locator("input[name=ring-time]").fill("18:30");
    await anfrage;

    // ... und das Feld klappt wieder zu, damit die Treffer sichtbar werden
    // (gemeldet 18.12.).
    await expect(page.locator("input[name=ring-time]")).toHaveCount(0, { timeout: 10_000 });
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });
  });

  test("Filter in der Schnellwahl: neue Suche mit dem Filter", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Aufklappen/Zuklappen gibt es mobil");
    await page.addInitScript((favorites) => {
      try {
        localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
        localStorage.setItem("fahrplan:search-mode", "ring");
      } catch {
        /* privater Modus */
      }
    }, FAVS);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const ring = page.getByTestId("ring-search");
    await expect(ring).toBeVisible();
    await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
    await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();

    const zeilen = page.getByTestId("connection-row");
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });

    await ring.click({ position: { x: 8, y: 8 } });
    await page.getByRole("button", { name: /^Filter/ }).click();
    await expect(page.getByText("Verbindungsart")).toBeVisible();

    // Filterwahl sucht sofort neu (gemeldet 18.12.) ...
    const anfrage = page.waitForRequest(
      (request) =>
        request.url().includes("/api/connections") &&
        request.url().includes("routeType=leastinterchange"),
      { timeout: 45_000 },
    );
    await page.getByRole("button", { name: "wenig Umstiege" }).click();
    await anfrage;

    // ... und das Feld klappt zu, damit die Treffer wieder sichtbar sind.
    await expect(page.getByText("Verbindungsart")).toHaveCount(0, { timeout: 10_000 });
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });
  });

  test("Wechsel zur Suchmaske laesst das Ergebnis der Schnellwahl stehen", async ({ page }) => {
    await page.addInitScript((favorites) => {
      try {
        localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
        localStorage.setItem("fahrplan:search-mode", "ring");
      } catch {
        /* privater Modus */
      }
    }, FAVS);

    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
    const ring = page.getByTestId("ring-search");
    await expect(ring).toBeVisible();
    await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
    await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();

    const zeilen = page.getByTestId("connection-row");
    await expect(zeilen.first()).toBeVisible({ timeout: 45_000 });

    await umschalten(page, "Suchmaske");
    await expect(page.locator("form[data-search-form]")).toBeVisible();
    await expect(zeilen.first()).toBeVisible();
    const boxes = page.locator("input[role=combobox]");
    await expect(boxes.first()).toHaveValue(/Bahnhof Bozen/);
    await expect(boxes.nth(1)).toHaveValue(/Bahnhof Meran/);

    // Die ueber die Schnellwahl gestartete Verbindung steht in „Zuletzt gesucht".
    await page.locator("form[data-search-form]").dispatchEvent("pointerdown");
    await expect(page.getByText("Zuletzt gesucht")).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Bozen, Bahnhof Bozen → Meran, Bahnhof Meran",
        exact: true,
      }),
    ).toBeVisible();
  });
});
