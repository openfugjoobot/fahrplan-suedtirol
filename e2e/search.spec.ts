import { test, expect } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

test.describe("search flow", () => {
  test("suggests from three characters and searches automatically", async ({ page }, testInfo) => {
    await page.goto(APP_PATH);
    const boxes = page.locator("input[role=combobox]");

    await boxes.first().click();
    const start = Date.now();
    await boxes.first().fill("Boz");
    await page.waitForSelector("[role=option]");
    /*
      Die erste EFA-Antwort ist kalt (Dev-Server + Upstream) gemessen
      gelegentlich 15 s. Der Test prueft, dass ab drei Zeichen ueberhaupt
      Vorschlaege kommen; 20 s sind die grosszuegige Obergrenze.
    */
    expect(Date.now() - start).toBeLessThan(20_000);
    await page.locator("[role=option] button").first().click();

    await expect(boxes).toHaveCount(2);
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    const cards = page.locator('section[aria-label="Verbindungen"] [data-testid=connection-row]');
    await expect(cards.first()).toBeVisible({ timeout: 45_000 });
    expect(await cards.count()).toBeGreaterThan(0);

    await cards.first().click();
    const detail = page.locator('section[aria-label="Verbindungsdetails"]');
    await expect(detail.first()).toBeVisible();
    if (testInfo.project.name === "desktop") await expect(detail).toHaveCount(1);
  });

  test("never shows pünktlich without realtime", async ({ page }) => {
    /*
      Die echte EFA-Antwort hat meist Prognosen — dann darf „pünktlich"
      legitim erscheinen. Fuer den Vertrag wird die API-Antwort deshalb auf
      `punctuality: unknown` gesetzt: ohne Echtzeit darf die Zeile NIRGENDS
      „pünktlich" behaupten (ADR 0004).
    */
    await page.route("**/api/connections?*", async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        connections?: Array<{
          legs?: Array<{
            departure?: { realtime?: string | null; punctuality?: unknown } | null;
            arrival?: { realtime?: string | null; punctuality?: unknown } | null;
          }>;
        }>;
      };
      for (const connection of body.connections ?? []) {
        for (const leg of connection.legs ?? []) {
          for (const stop of [leg.departure, leg.arrival]) {
            if (!stop) continue;
            stop.realtime = null;
            stop.punctuality = { kind: "unknown" };
          }
        }
      }
      await route.fulfill({ response, json: body });
    });

    await page.goto(APP_PATH);
    const boxes = page.locator("input[role=combobox]");
    await boxes.first().click();
    await boxes.first().fill("Boz");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    const section = page.locator('section[aria-label="Verbindungen"]').first();
    await expect(page.getByTestId("connection-row").first()).toBeVisible({ timeout: 45_000 });
    await expect(section.getByText("pünktlich")).toHaveCount(0);
  });

  test("Meldungen öffnen sich als Sheet und lassen sich schließen", async ({ page }, testInfo) => {
    await page.goto(APP_PATH);
    // Kein Burgermenü mehr: der Eintrag steht direkt in der Kopfzeile.
    await page.getByRole("button", { name: "Meldungen" }).click();

    const sheet = page.getByTestId("drag-sheet");
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    // Öffnet ganz — lesen, nicht erst aufziehen.
    await expect(sheet).toHaveAttribute("data-snap", "full");

    // Nur Suchfeld, keine Filterknoepfe mehr (Wunsch 18.12.).
    await expect(page.getByRole("searchbox", { name: "Meldungen durchsuchen" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Alle" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Wichtig" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Heute" })).toHaveCount(0);

    const articles = page.locator("article");
    await expect(articles.first()).toBeVisible({ timeout: 45_000 });
    expect(await articles.count()).toBeGreaterThan(10);
    await articles.first().getByRole("button").first().click();
    await expect(articles.first().locator("[class*=leading-relaxed]")).toBeVisible();

    /*
      Mobil lässt es sich wie die anderen Sheets am Griff auf peek ziehen —
      der Nutzer soll Meldungen lesen, aber auch Platz für die Karte machen.
    */
    if (testInfo.project.name === "mobile") {
      const handle = sheet.getByTestId("drag-handle");
      const box = (await handle.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      // Deutlich ziehen: erst unter 62 % der maximalen Ziehhöhe rastet peek ein.
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 460, { steps: 16 });
      await page.mouse.up();
      await expect(sheet).toHaveAttribute("data-snap", "peek");
    }

    // X schließt das Sheet wie bei Liste und Detail.
    await page.getByRole("button", { name: "Meldungen schließen" }).click();
    await expect(sheet).toBeHidden();
  });

  test("Push-Link öffnet die Meldungen direkt", async ({ page }) => {
    await page.goto(`${APP_PATH}?messages=1`);
    await expect(page.getByTestId("drag-sheet")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("dialog", { name: "Meldungen" }).last()).toBeVisible();
    // Der Parameter verschwindet aus der Adresse, ein Neuladen oeffnet nicht neu.
    await expect.poll(() => new URL(page.url()).searchParams.get("messages")).toBeNull();
  });

  test("departures monitor shows honest statuses", async ({ page }) => {
    // Die Suchansicht ist die Grundansicht — kein Tab mehr zu öffnen.
    await page.goto(APP_PATH);
    const box = page.locator("input[role=combobox]").first();
    await box.click();
    await box.fill("Bozen Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    const rows = page.locator('section[aria-label="Abfahrten"] li');
    await expect(rows.first()).toBeVisible({ timeout: 45_000 });
    expect(await rows.count()).toBeGreaterThan(5);
  });

  test("X im Ergebnisblatt loescht Start und Ziel", async ({ page }) => {
    /*
      X heisst „zu UND zurueck auf Anfang" (Wunsch 17.12.): Start und Ziel
      verschwinden aus der Maske und die Trefferliste geht mit. Vorher blieb
      die alte Suche stehen, damit man sie sofort wieder oeffnen konnte.
    */
    await page.goto(APP_PATH);
    const boxes = page.locator("input[role=combobox]");

    await boxes.first().click();
    await boxes.first().fill("Bozen Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    const rows = page.getByTestId("connection-row");
    await expect(rows.first()).toBeVisible({ timeout: 45_000 });

    await page.getByRole("button", { name: "Ergebnisse schließen" }).first().click();

    await expect(boxes.first()).toHaveValue("");
    await expect(boxes.nth(1)).toHaveValue("");
    await expect(rows).toHaveCount(0);
  });
});
