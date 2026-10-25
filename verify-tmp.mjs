import { chromium } from "playwright";

const base = "https://fahrplan.fugjoo.com";
const browser = await chromium.launch({
  executablePath: "/home/ubuntu/.cache/ms-playwright/chromium-1208/chrome-linux/chrome",
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "de-DE" });
const page = await ctx.newPage();
const reqs = [];
page.on("request", (r) => { if (r.url().includes("/api/departures")) reqs.push(Date.now()); });

await page.goto(base, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const form = page.locator('form[aria-label="Verbindungssuche"]');
const from = form.locator("input").first();
await from.click();
await from.fill("Brixen, Bahnhof Brixen");
await page.waitForTimeout(1400);
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForTimeout(4000);

const header = page.locator('[data-sheet-head]');
const repeatIcons = await header.locator('button:has(svg)').count();
console.log("header buttons (incl. close):", repeatIcons);
const toggle = header.locator('button[aria-label*="Auto-Aktualisierung"]');
console.log("auto toggle found:", await toggle.count(), "pressed:", await toggle.first().getAttribute("aria-pressed"));
const refresh = header.locator('button[aria-label="Verbindungen aktualisieren"]');
console.log("manual refresh found in departures:", await refresh.count());

// auto-reload should fire within 31s
const before = reqs.length;
console.log("waiting 32s for auto-refresh…");
await page.waitForTimeout(32000);
console.log("departures requests in 32s:", reqs.length - before, "(expect >=1)");

// toggle off
await toggle.first().click();
await page.waitForTimeout(500);
console.log("after toggle pressed:", await toggle.first().getAttribute("aria-pressed"));
const before2 = reqs.length;
console.log("waiting 32s with auto-reload OFF…");
await page.waitForTimeout(32000);
console.log("departures requests with OFF:", reqs.length - before2, "(expect 0)");

await browser.close();
