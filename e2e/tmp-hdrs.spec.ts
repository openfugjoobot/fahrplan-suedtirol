import { test } from "@playwright/test";

test("header parity", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.waitForTimeout(1800);
  const from = page.getByRole("combobox", { name: "Start" });
  const to = page.getByRole("combobox", { name: "Ziel" });
  await from.fill("Bozen Waltherplatz");
  await page.waitForTimeout(1400);
  await page.getByRole("option").first().click();
  await page.waitForTimeout(3000);
  const titleStyle = async (sel: string) => page.locator(sel).first().evaluate((el) => { const cs = getComputedStyle(el); return { size: cs.fontSize, weight: cs.fontWeight, h: Math.round((el as HTMLElement).getBoundingClientRect().height) }; });
  const depTitle = await titleStyle("[data-testid=drag-sheet] p");
  await page.screenshot({ path: "/home/ubuntu/.openclaw/workspace/reports/hdr-dep.png", clip: { x: 0, y: 380, width: 390, height: 130 } });
  await to.fill("Meran Bahnhof");
  await page.waitForTimeout(1400);
  await page.getByRole("option").first().click();
  await page.waitForTimeout(3000);
  const listTitle = await titleStyle("[data-testid=drag-sheet] p");
  await page.screenshot({ path: "/home/ubuntu/.openclaw/workspace/reports/hdr-list.png", clip: { x: 0, y: 380, width: 390, height: 130 } });
  await page.getByTestId("connection-row").first().click();
  await page.waitForTimeout(900);
  const detailTitle = await titleStyle("[aria-label=\x27Verbindungsdetails\x27] p");
  await page.screenshot({ path: "/home/ubuntu/.openclaw/workspace/reports/hdr-detail.png", clip: { x: 0, y: 380, width: 390, height: 130 } });
  console.log("HDRS", JSON.stringify({ depTitle, listTitle, detailTitle }));
});
