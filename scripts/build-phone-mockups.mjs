#!/usr/bin/env node
/**
 * Baut aus den Rohaufnahmen (public/landing/raw/) fertige Telefon-Mockups
 * (public/landing/mockups/).
 *
 * Das Gehaeuse liegt randlos an allen vier Bildkanten; nur die Ecken sind
 * durchsichtig. So sitzt das Bild im Slider ohne Saum und ohne weissen Kasten.
 *
 * Usage: node scripts/build-phone-mockups.mjs [--only karte]
 */
import { chromium } from "playwright";
import { existsSync, readFileSync, readdirSync, mkdirSync } from "node:fs";

const RAW = "public/landing/raw";
const OUT = "public/landing/mockups";

const BEZEL = {
  dark:  { body: "#101216", inner: "#000" },
  light: { body: "#e7e9ed", inner: "#fff" },
};

const W = 340;
const H = Math.round((W * 844) / 390);
const PAD = 15;
const RADIUS = 58;
const SCREEN_R = 46;

const onlyIdx = process.argv.indexOf("--only");
const only = onlyIdx > -1 ? process.argv[onlyIdx + 1] : null;

if (!existsSync(RAW)) {
  console.error(`Keine Rohaufnahmen in ${RAW}. Zuerst capture-landing-screenshots.mjs laufen lassen.`);
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });

const dateien = readdirSync(RAW).filter((f) => f.endsWith(".png"));
const namen = [...new Set(dateien.map((f) => f.replace(/-(dark|light)\.png$/, "")))]
  .filter((n) => !only || n === only);

const browser = await chromium.launch({ headless: true });

for (const name of namen) {
  for (const theme of ["dark", "light"]) {
    const quelle = `${RAW}/${name}-${theme}.png`;
    if (!existsSync(quelle)) continue;
    const c = BEZEL[theme];
    const b64 = readFileSync(quelle).toString("base64");

    const ctx = await browser.newContext({
      viewport: { width: W + PAD * 2, height: H + PAD * 2 },
      deviceScaleFactor: 2,
    });
    const p = await ctx.newPage();
    await p.setContent(`
<!doctype html><html><head><style>
  html, body { margin: 0; padding: 0; background: transparent; }
  .frame {
    width: ${W + PAD * 2}px; height: ${H + PAD * 2}px;
    border-radius: ${RADIUS}px; background: ${c.body};
    padding: ${PAD}px; box-sizing: border-box;
  }
  .screen {
    width: ${W}px; height: ${H}px;
    border-radius: ${SCREEN_R}px; overflow: hidden; background: ${c.inner};
  }
  .screen img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top center; }
</style></head><body>
  <div class="frame"><div class="screen"><img src="data:image/png;base64,${b64}"></div></div>
</body></html>`, { waitUntil: "load" });

    await p.waitForTimeout(300);
    await p.screenshot({
      path: `${OUT}/${name}-${theme}.png`,
      omitBackground: true,
      clip: { x: 0, y: 0, width: W + PAD * 2, height: H + PAD * 2 },
    });
    await ctx.close();
    console.log(`  OK ${name}-${theme}.png`);
  }
}

await browser.close();
