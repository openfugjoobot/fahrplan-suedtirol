import { chromium } from "@playwright/test";
const url = "http://127.0.0.1:3211/?stop=66000468&name=Bahnhof%20Bozen&place=Bozen&coord=11.358386%2C46.496637";
const browser = await chromium.launch({ executablePath: "/home/ubuntu/.cache/ms-playwright/chromium-1208/chrome-linux/chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const reqs = [];
page.on("request", (r) => { const u = r.url(); if (u.includes("/platforms")) reqs.push(u.replace(/^.*\/api/, "/api")); });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(6000);

const dots = page.locator(".stop-dot--hit");
const n = await dots.count();
const ergebnisse = [];
for (let i = 0; i < n; i++) {
  const before = reqs.length;
  await dots.nth(i).tap({ force: true });
  await page.waitForTimeout(3500);
  ergebnisse.push({
    index: i,
    popover: await page.locator(".stop-popup").count(),
    pins: await page.locator(".platform-pin").count(),
    neueAnfragen: reqs.length - before,
    name: (await page.locator(".stop-popup__title").first().textContent().catch(() => null)) ?? null,
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
}
console.log(JSON.stringify({ dots: n, ergebnisse, anfragen: reqs, fehler: errors }, null, 1));
await browser.close();
