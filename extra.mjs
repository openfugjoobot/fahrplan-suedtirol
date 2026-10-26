import { chromium } from "playwright";
const b = await chromium.launch({ headless: true });
const VP = { width: 390, height: 844 };
for (const theme of ["dark","light"]) {
  const ctx = await b.newContext({ viewport: VP, deviceScaleFactor: 2, colorScheme: theme });
  const p = await ctx.newPage();
  const snap = (n) => p.screenshot({ path: `public/landing/${n}-${theme}.png`, fullPage: false });

  // 1) Filter-Panel
  console.log(theme + " filter");
  await p.goto("https://fahrplan.fugjoo.com/de?nobanner", { waitUntil: "networkidle", timeout: 30000 });
  await p.waitForTimeout(3500);
  const fb = p.locator("button:has-text('Filter')").first();
  if (await fb.isVisible({ timeout: 3000 }).catch(() => false)) { await fb.click(); await p.waitForTimeout(2500); }
  await snap("filter");

  // 2) Haltestelle im Umkreis mit Abfahrten (Karte + Liste)
  console.log(theme + " umkreis");
  await p.goto("https://fahrplan.fugjoo.com/de?nobanner", { waitUntil: "networkidle", timeout: 30000 });
  await p.waitForTimeout(4000);
  // Standortpunkt oder Marker antippen falls vorhanden, sonst Suchfeld
  const inp = p.locator("input").first();
  await inp.click(); await inp.fill("Bozen Waltherplatz"); await p.waitForTimeout(2500);
  const o = p.locator("button").filter({ hasText: /Waltherplatz/ }).first();
  if (await o.isVisible({ timeout: 3000 }).catch(() => false)) { await o.click(); await p.waitForTimeout(5000); }
  await snap("umkreis");

  await ctx.close();
}
await b.close();
console.log("DONE");
