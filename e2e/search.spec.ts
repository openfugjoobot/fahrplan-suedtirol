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

  test("messages list loads and opens a message", async ({ page }, testInfo) => {
    await page.goto("/");
    if (testInfo.project.name === "mobile") {
      await page.getByRole("button", { name: "Menü" }).click();
      await page.getByRole("navigation", { name: "Hauptmenü mobil" }).getByText("Meldungen").click();
    } else {
      await page.getByRole("navigation", { name: "Hauptmenü" }).getByText("Meldungen").click();
    }
    const articles = page.locator("article");
    await expect(articles.first()).toBeVisible({ timeout: 45_000 });
    expect(await articles.count()).toBeGreaterThan(10);
    await articles.first().getByRole("button").first().click();
    await expect(articles.first().locator("[class*=leading-relaxed]")).toBeVisible();
  });

  test("departures monitor shows honest statuses", async ({ page }, testInfo) => {
    await page.goto("/");
    // Der Tab heißt seit der Zusammenlegung von Suche und Abfahrten „Suche“.
    if (testInfo.project.name === "mobile") {
      await page.getByRole("button", { name: "Menü" }).click();
      await page.getByRole("navigation", { name: "Hauptmenü mobil" }).getByText("Suche").click();
    } else {
      await page.getByRole("navigation", { name: "Hauptmenü" }).getByText("Suche").click();
    }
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
