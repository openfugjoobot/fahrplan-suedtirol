import { chromium } from "playwright";
const CH = "/home/ubuntu/.cache/ms-playwright/chromium-1208/chrome-linux/chrome";
const base = process.env.BASE ?? "https://fahrplan.fugjoo.com";
const b = await chromium.launch({ executablePath: CH, args: ["--no-sandbox", "--disable-setuid-sandbox"] });
const ctx = await b.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: "de-DE",
  colorScheme: "dark",
  hasTouch: true,
});
const d = await ctx.newPage();

// 1) Abfahrten mit Live-Zeiten
await d.goto(base + "/de?stop=66000468&name=Bahnhof%20Bozen&coord=11.358386,46.496637&place=Bozen", { waitUntil: "domcontentloaded" });
await d.waitForTimeout(9000);
await d.screenshot({ path: "public/landing/abfahrten.png" });

// 2) Fahrzeugverlauf
await d.locator('[data-animate-row="departure"]').first().click({ timeout: 8000 });
await d.waitForTimeout(1400);
await d.locator('[data-animate-row="departure"]').first().click({ timeout: 8000 });
await d.waitForTimeout(6000);
await d.screenshot({ path: "public/landing/verlauf.png" });

// 3) Verbindung mit Karte
await d.goto(base + "/de?from=66000997&to=66000468&fromName=Brixen%2C%20Bahnhof&fromCoord=11.65%2C46.71&toName=Bozen%2C%20Bahnhof&toCoord=11.358386%2C46.496637&date=2026-10-25&time=17%3A00", { waitUntil: "domcontentloaded" });
await d.waitForTimeout(11000);
await d.screenshot({ path: "public/landing/verbindungen.png" });
await d.locator('[data-testid="connection-row"]').first().click();
await d.waitForTimeout(6000);
await d.screenshot({ path: "public/landing/details.png" });

// 4) Meldungen
await d.goto(base + "/de", { waitUntil: "domcontentloaded" });
await d.waitForTimeout(8000);
await d.getByRole("button", { name: /Meldungen/ }).first().click();
await d.waitForTimeout(4000);
await d.screenshot({ path: "public/landing/meldungen.png" });
await b.close();
