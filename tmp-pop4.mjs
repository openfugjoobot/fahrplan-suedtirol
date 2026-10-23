import { chromium } from "@playwright/test";
const b = await chromium.launch({ executablePath: "/home/ubuntu/.cache/ms-playwright/chromium-1208/chrome-linux/chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const fehler = [];
p.on("console", (m) => { if (m.type() === "error") fehler.push(m.text().slice(0, 120)); });
await p.goto("http://127.0.0.1:3211/");
await p.waitForSelector(".stop-dot", { timeout: 40000 });
await p.waitForTimeout(800);
const punkte = await p.evaluate(() => [...document.querySelectorAll(".stop-dot")].map((e) => e.getBoundingClientRect()).filter((r) => r.x > 420 && r.x < 1300 && r.y > 120 && r.y < 800).slice(0, 12).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })));
for (const pt of punkte) {
  await p.mouse.click(pt.x, pt.y);
  await p.waitForTimeout(8000);
  const info = await p.evaluate(() => {
    const zeilen = [...document.querySelectorAll(".stop-popup__deps > li")];
    const pop = document.querySelector(".leaflet-popup");
    return { titel: document.querySelector(".stop-popup__title")?.textContent ?? null, zeilen: zeilen.map((e) => Math.round(e.getBoundingClientRect().height)), hoehe: pop ? Math.round(pop.getBoundingClientRect().height) : null, leer: Boolean(document.querySelector(".stop-popup__empty")) };
  });
  console.log(JSON.stringify(info));
  if (info.zeilen.length) { await p.locator(".leaflet-popup").screenshot({ path: "/tmp/pop-finetune.png" }); break; }
}
console.log("Konsolenfehler:", fehler.slice(0, 3));
await b.close();
