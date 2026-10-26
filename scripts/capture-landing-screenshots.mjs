#!/usr/bin/env node
import { chromium } from "playwright";

const BASE = "http://localhost:3005";
const THEMES = ["dark", "light"];
const VIEWPORT = { width: 390, height: 844 };

async function snap(name, thema, page) {
  await page.waitForTimeout(1000);
  // Rohaufnahmen getrennt von den fertigen Mockups; nur letztere gehen live.
  await page.screenshot({ path: `public/landing/raw/${name}-${thema}.png`, fullPage: false });
  console.log(`  OK raw/${name}-${thema}.png`);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  for (const thema of THEMES) {
    const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: thema });
    const p = await ctx.newPage();

    console.log(`\n=== ${thema} ===`);

    // -- Abfahrten --
    console.log("Abfahrten");
    await p.goto(`${BASE}/de`, { waitUntil: "networkidle", timeout: 30000 });
    await p.waitForTimeout(2000);
    const inp = p.locator('input').first();
    await inp.click();
    await inp.fill("Bozen");
    await p.waitForTimeout(1500);
    const opt = p.locator('[role="option"], li button').first();
    if (await opt.isVisible({ timeout: 4000 }).catch(() => false)) await opt.click();
    await p.waitForTimeout(4000);
    await snap("abfahrten", thema, p);

    // -- Verlauf --
    console.log("Verlauf");
    const dep = p.locator('li, [role="listitem"], button').filter({ hasText: /^[0-9]/ }).first();
    if (await dep.isVisible({ timeout: 2000 }).catch(() => false)) {
      await dep.click();
      await p.waitForTimeout(4000);
    }
    await snap("verlauf", thema, p);

    // close overlay
    const x = p.locator('[aria-label*="schließen"], [data-testid="close"], button:has(svg)').last();
    if (await x.isVisible({ timeout: 1500 }).catch(() => false)) { await x.click(); await p.waitForTimeout(800); }
    if (await x.isVisible({ timeout: 1000 }).catch(() => false)) { await x.click(); await p.waitForTimeout(500); }

    // -- Verbindungen --
    console.log("Verbindungen");
    await p.goto(`${BASE}/de`, { waitUntil: "networkidle", timeout: 30000 });
    await p.waitForTimeout(2000);
    const fi = p.locator('input').first();
    await fi.click(); await fi.fill("Mals"); await p.waitForTimeout(1500);
    const o1 = p.locator('[role="option"]').first();
    if (await o1.isVisible({ timeout: 3000 }).catch(() => false)) { await o1.click(); await p.waitForTimeout(1200); }
    const ti = p.locator('input').nth(1);
    if (await ti.isVisible({ timeout: 2000 }).catch(() => false)) { await ti.click(); await ti.fill("Bruneck"); await p.waitForTimeout(1500); }
    const o2 = p.locator('[role="option"]').first();
    if (await o2.isVisible({ timeout: 3000 }).catch(() => false)) { await o2.click(); await p.waitForTimeout(3000); }
    await snap("verbindungen", thema, p);

    // -- Verbindungen Details --
    console.log("Verbindungen Details");
    const ci = p.locator('li, [role="listitem"]').first();
    if (await ci.isVisible({ timeout: 2000 }).catch(() => false)) { await ci.click(); await p.waitForTimeout(3000); }
    await snap("verbindungen-details", thema, p);

    // close
    if (await x.isVisible({ timeout: 1000 }).catch(() => false)) { await x.click(); await p.waitForTimeout(500); }
    if (await x.isVisible({ timeout: 1000 }).catch(() => false)) { await x.click(); await p.waitForTimeout(500); }

    // -- Details --
    console.log("Details");
    await snap("details", thema, p);

    // -- Meldungen --
    console.log("Meldungen");
    await p.goto(`${BASE}/de`, { waitUntil: "networkidle", timeout: 30000 });
    await p.waitForTimeout(2000);
    const mb = p.locator('[aria-label*="Meldungen"], button:has-text("Meldung")').first();
    if (await mb.isVisible({ timeout: 2000 }).catch(() => false)) { await mb.click(); await p.waitForTimeout(3000); }
    await snap("meldungen", thema, p);

    await ctx.close();
  }
  await browser.close();
  console.log("\nDONE");
}
main().catch(e => { console.error(e); process.exit(1); });
