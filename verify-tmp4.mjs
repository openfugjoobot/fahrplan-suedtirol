import { chromium } from "playwright";
const CH = "/home/ubuntu/.cache/ms-playwright/chromium-1208/chrome-linux/chrome";
const base = process.env.BASE ?? "https://fahrplan.fugjoo.com";
const depUrl = `${base}/?stop=66000468&name=Bahnhof%20Bozen&coord=11.358386,46.496637&place=Bozen`;
const b = await chromium.launch({ executablePath: CH, args: ["--no-sandbox", "--disable-setuid-sandbox"] });
const d = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "de-DE" })).newPage();
await d.goto(depUrl, { waitUntil: "networkidle" });
await d.waitForTimeout(8000);
const rows = d.locator('[data-animate-row="departure"]');
const n = Math.min(await rows.count(), 6);
let geprueft = 0, grauOk = 0, farbig = 0;
for (let i = 0; i < n; i++) {
  try {
    await rows.nth(i).click({ timeout: 6000 });
    await d.waitForTimeout(1600);
    const r = await d.evaluate(() => {
      const dlg = document.querySelector('[aria-label="Fahrtverlauf"]');
      if (!dlg) return null;
      const delta = (sel) => {
        const row = dlg.querySelector(sel);
        if (!row) return null;
        const s = [...row.querySelectorAll("span")].find((x) => /^[+-]?\d+$/.test((x.textContent || "").trim()) && !x.children.length);
        return s ? { text: s.textContent, farbig: (s.getAttribute("style") || "").includes("--delay") } : null;
      };
      return { davor: delta('[data-testid="trip-stop-passed"]'), danach: delta('[data-testid="trip-stop-next"]') };
    });
    if (r?.davor) { geprueft++; if (!r.davor.farbig) grauOk++; else farbig++; console.log(`Zeile ${i + 1}: vergangen ${r.davor.text} farbig=${r.davor.farbig}`); }
    await d.keyboard.press("Escape").catch(() => {});
    await d.locator('button[aria-label="Fahrtverlauf schließen"]').click({ timeout: 4000 }).catch(async () => {
      await d.locator('button[aria-label="Details schließen"]').click({ timeout: 4000 }).catch(() => {});
    });
    await d.waitForTimeout(900);
  } catch (e) { console.log(`Zeile ${i + 1}: ${e.message.split("\n")[0]}`); }
}
console.log(`Vergangene Abweichungen geprueft: ${geprueft} | grau: ${grauOk} | noch farbig: ${farbig}`);
await b.close();
