import { chromium } from "playwright";
const b = await chromium.launch({ headless: true });
const VP = { width: 390, height: 844 };
for (const theme of ["dark","light"]) {
  const ctx = await b.newContext({ viewport: VP, deviceScaleFactor: 2, colorScheme: theme });
  const p = await ctx.newPage();
  const snap = (n) => p.screenshot({ path: `public/landing/${n}-${theme}.png`, fullPage: false });

  console.log(theme + " karte");
  await p.goto("https://fahrplan.fugjoo.com/de?nobanner", { waitUntil: "networkidle", timeout: 30000 });
  await p.waitForTimeout(4000);
  await snap("karte");

  console.log(theme + " suche");
  const i0 = p.locator("input").first();
  await i0.click(); await i0.fill("Bozen"); await p.waitForTimeout(2500);
  await snap("suche");
  await p.keyboard.press("Escape");

  console.log(theme + " abfahrten");
  await p.goto("https://fahrplan.fugjoo.com/de?nobanner", { waitUntil: "networkidle", timeout: 30000 });
  await p.waitForTimeout(3500);
  const inp = p.locator("input").first();
  await inp.click(); await inp.fill("Mals"); await p.waitForTimeout(2500);
  let o = p.locator("button").filter({ hasText: /^Bahnhof Mals/ }).first();
  if (await o.isVisible({ timeout: 3000 }).catch(() => false)) { await o.click(); await p.waitForTimeout(5000); }
  await snap("abfahrten");

  console.log(theme + " verlauf");
  const rows = p.locator("[data-animate-row=departure]");
  if (await rows.count() > 2) {
    await rows.nth(2).click(); await p.waitForTimeout(2500);
    await rows.nth(2).click(); await p.waitForTimeout(7000);
  }
  await snap("verlauf");

  console.log(theme + " verbindungen");
  await p.goto("https://fahrplan.fugjoo.com/de?nobanner", { waitUntil: "networkidle", timeout: 30000 });
  await p.waitForTimeout(3500);
  const ins = p.locator("input");
  await ins.nth(0).click(); await ins.nth(0).fill("Mals"); await p.waitForTimeout(2500);
  o = p.locator("button").filter({ hasText: /^Bahnhof Mals/ }).first();
  if (await o.isVisible({ timeout: 3000 }).catch(() => false)) { await o.click(); await p.waitForTimeout(1500); }
  await ins.nth(1).click(); await ins.nth(1).fill("Bruneck"); await p.waitForTimeout(2500);
  o = p.locator("button").filter({ hasText: /^Bahnhof Bruneck/ }).first();
  if (await o.isVisible({ timeout: 3000 }).catch(() => false)) { await o.click(); await p.waitForTimeout(6000); }
  await snap("verbindungen");

  console.log(theme + " details");
  const row = p.locator("[data-testid=connection-row]").first();
  if (await row.isVisible({ timeout: 5000 }).catch(() => false)) { await row.click(); await p.waitForTimeout(7000); }
  await snap("details");

  console.log(theme + " meldungen");
  await p.goto("https://fahrplan.fugjoo.com/de?nobanner", { waitUntil: "networkidle", timeout: 30000 });
  await p.waitForTimeout(4000);
  const mb = p.locator("button[aria-label*='Meldungen']").first();
  if (await mb.isVisible({ timeout: 3000 }).catch(() => false)) { await mb.click(); await p.waitForTimeout(4500); }
  await snap("meldungen");

  await ctx.close();
}
await b.close();
console.log("DONE");
