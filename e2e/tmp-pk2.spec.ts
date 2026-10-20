import { test } from "@playwright/test";

test("detail peek small click", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const from = page.getByRole("combobox", { name: "Start" });
  const to = page.getByRole("combobox", { name: "Ziel" });
  await from.fill("Neumarkt Fleimstalerstraße 68");
  await page.waitForTimeout(1500);
  await page.getByRole("option", { name: /68\/4/ }).first().click();
  await to.fill("Brixen Bahnhof");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: /Verbindungen suchen/ }).click();
  await page.getByTestId("connection-row").first().waitFor({ timeout: 40000 });
  await page.getByTestId("connection-row").first().click();
  await page.waitForTimeout(1000);
  const ds = page.locator("[data-testid=drag-sheet]").last();
  await page.mouse.click(40, 80);
  await page.waitForTimeout(900);
  const peek = { snap: await ds.getAttribute("data-snap"), h: Math.round((await ds.boundingBox())!.height) };
  // zurück zur Liste: Detail schließen
  await page.getByRole("button", { name: "Details schließen" }).click().catch(() => {});
  await page.waitForTimeout(700);
  console.log("PEEK", JSON.stringify(peek));
  await page.screenshot({ path: "/home/ubuntu/.openclaw/workspace/reports/detail-peek.png" });
});
