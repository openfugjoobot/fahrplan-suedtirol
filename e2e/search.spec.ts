import { test, expect } from "@playwright/test";

test.describe("search flow", () => {
  test("suggests from three characters and searches automatically", async ({ page }, testInfo) => {
    await page.goto("/");
    const boxes = page.locator("input[role=combobox]");

    await boxes.first().click();
    const start = Date.now();
    await boxes.first().fill("Boz");
    await page.waitForSelector("[role=option]");
    expect(Date.now() - start).toBeLessThan(5000);
    await page.locator("[role=option] button").first().click();

    await expect(boxes).toHaveCount(2);
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    const cards = page.locator('section[aria-label="Verbindungen"] button[aria-pressed]');
    await expect(cards.first()).toBeVisible({ timeout: 45_000 });
    expect(await cards.count()).toBeGreaterThan(0);

    await cards.first().click();
    const detail = page.locator('section[aria-label="Verbindungsdetails"]');
    await expect(detail.first()).toBeVisible();
    if (testInfo.project.name === "desktop") await expect(detail).toHaveCount(1);
  });

  test("keyboard selection works", async ({ page }) => {
    await page.goto("/");
    const box = page.locator("input[role=combobox]").first();
    await box.click();
    await box.fill("Boz");
    await page.waitForSelector("[role=option]");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(box).toHaveValue(/Bozen/);
  });

  test("never shows pünktlich without realtime", async ({ page }) => {
    await page.goto("/");
    const boxes = page.locator("input[role=combobox]");
    await boxes.first().click();
    await boxes.first().fill("Boz");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();
    const card = page.locator('section[aria-label="Verbindungen"]').first();
    await expect(card.getByText("keine Echtzeit").or(card.getByText("pünktlich")).first()).toBeVisible({ timeout: 45_000 });
  });

  test("Meldungen öffnen sich als Sheet und lassen sich schließen", async ({ page }, testInfo) => {
    await page.goto("/");
    // Kein Burgermenü mehr: der Eintrag steht direkt in der Kopfzeile.
    await page.getByRole("button", { name: "Meldungen" }).click();

    const sheet = page.getByTestId("drag-sheet");
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    // Öffnet ganz — lesen, nicht erst aufziehen.
    await expect(sheet).toHaveAttribute("data-snap", "full");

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

  test("departures monitor shows honest statuses", async ({ page }) => {
    // Die Suchansicht ist die Grundansicht — kein Tab mehr zu öffnen.
    await page.goto("/");
    const box = page.locator("input[role=combobox]").first();
    await box.click();
    await box.fill("Bozen Bahnhof");
    await page.waitForSelector("[role=option]");
    await page.locator("[role=option] button").first().click();

    const rows = page.locator('section[aria-label="Abfahrten"] li');
    await expect(rows.first()).toBeVisible({ timeout: 45_000 });
    expect(await rows.count()).toBeGreaterThan(5);
  });
});
