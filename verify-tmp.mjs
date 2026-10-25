import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const CH = "/home/ubuntu/.cache/ms-playwright/chromium-1208/chrome-linux/chrome";
const connUrl =
  "https://fahrplan.fugjoo.com/?from=66000997&to=66000468&fromName=Brixen%2C%20Tschuggmall%20Schule&fromCoord=11.651455%2C46.708472&toName=Bozen%2C%20Bahnhof%20Bozen&toCoord=11.358386%2C46.496637&date=2026-10-25&time=15%3A00";
const depUrl = "https://fahrplan.fugjoo.com/?stop=66000468&name=Bahnhof%20Bozen&coord=11.358386,46.496637&place=Bozen";
const out = [];
const log = (s) => out.push(String(s));

// Echter Zoom aus der Kachel-URL (ArcGIS: /tile/{z}/{y}/{x}).
const zoom = (p) =>
  p.evaluate(() => {
    const t = document.querySelector(".leaflet-tile");
    const m = t && t.getAttribute("src") && t.getAttribute("src").match(/\/tile\/(\d+)\//);
    return m ? Number(m[1]) : null;
  });
const snaps = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll("[data-snap]")].map((e) => {
      const d = e.querySelector('[role="dialog"]');
      return `${d ? d.getAttribute("aria-label") || "?" : e.className.slice(0, 12)}=${e.getAttribute("data-snap")}`;
    }),
  );
const tripSnap = (p) =>
  p.evaluate(() => {
    const d = document.querySelector('[aria-label="Fahrtverlauf"]');
    const s = d && d.closest("[data-snap]");
    return s ? s.getAttribute("data-snap") : null;
  });

const b = await chromium.launch({ executablePath: CH, args: ["--no-sandbox", "--disable-setuid-sandbox"] });

// ---------- Desktop: Etappen-Fokus ----------
const d = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "de-DE" })).newPage();
await d.goto(connUrl, { waitUntil: "networkidle" });
await d.waitForTimeout(9000);
await d.locator('[data-testid="connection-row"]').first().click();
await d.waitForTimeout(4500);
const legBtns = d.getByRole("button", { name: /Auf der Karte zeigen/ });
const z0 = await zoom(d);
log(`Desktop Etappen-Knöpfe: ${await legBtns.count()} | Zoom vorher: ${z0}`);

await legBtns.nth(0).click();
await d.waitForTimeout(3000);
const z1 = await zoom(d);
log(`nach Etappe 1: Zoom ${z1} (vorher ${z0}) -> ${z1 !== z0 ? "GEÄNDERT" : "unverändert"}`);
log(`Etappe 1 hervorgehoben: ${((await d.getByTestId("leg-card").first().getAttribute("class")) || "").includes("ring-[var(--brand)]")}`);

if ((await legBtns.count()) > 1) {
  await legBtns.nth((await legBtns.count()) - 1).click();
  await d.waitForTimeout(3000);
  const z2 = await zoom(d);
  log(`nach letzter Etappe: Zoom ${z2} -> ${z2 !== z1 ? "erneut geändert" : "unverändert"}`);
}
await legBtns.nth(0).click();
await d.waitForTimeout(3000);
const z3 = await zoom(d);
log(`nach zweitem Tipp auf Etappe 1: Zoom ${z3} -> ${z3 !== z1 ? "Fokus aufgehoben (andere Ansicht)" : "immer noch Etappe 1"}`);

// ---------- Desktop: Abfahrten -> Fahrzeugverlauf ----------
await d.goto(depUrl, { waitUntil: "networkidle" });
await d.waitForTimeout(9000);
await d.locator('[data-animate-row="departure"]').first().click();
await d.waitForTimeout(3000);
const txt = await d.locator('[aria-label="Fahrtverlauf"]').innerText().catch(() => "(kein Dialog)");
log(`Desktop Abfahrtszeile -> Dialog offen: ${/Fahrtverlauf/.test("x") ? (await d.getByRole("dialog", { name: "Fahrtverlauf" }).count()) > 0 : false}`);
log(`  Kopf: ${txt.replace(/\n+/g, " | ").slice(0, 90)}`);
log(`  "hier fährt er gerade ab" vorhanden: ${/hier fährt er gerade ab/.test(txt)}`);
log(`  "Zurück" im Dialog: ${/Zurück/.test(txt)}`);

// ---------- Mobil: erst aufklappen, dann Zeile ----------
const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE", hasTouch: true })).newPage();
await m.goto(depUrl, { waitUntil: "networkidle" });
await m.waitForTimeout(9000);
log(`Mobil Schnappstufen vorher: ${JSON.stringify(await snaps(m))}`);
await m.locator('[data-animate-row="departure"]').first().click();
await m.waitForTimeout(1500);
log(`Mobil nach Tipp auf Zeile (bei peek): Dialog=${(await m.getByRole("dialog", { name: "Fahrtverlauf" }).count()) > 0} | Stufen=${JSON.stringify(await snaps(m))}`);
if ((await m.getByRole("dialog", { name: "Fahrtverlauf" }).count()) === 0) {
  await m.locator('[data-animate-row="departure"]').first().click();
  await m.waitForTimeout(2000);
  log(`Mobil zweiter Tipp (Liste offen): Dialog=${(await m.getByRole("dialog", { name: "Fahrtverlauf" }).count()) > 0} | Fahrzeugverlauf-Stufe=${await tripSnap(m)}`);
}
await b.close();
writeFileSync("/tmp/verify-leg.txt", out.join("\n") + "\n");
console.log(out.join("\n"));
