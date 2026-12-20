#!/usr/bin/env node
/**
 * Baut aus den Sprach-spezifischen Rohaufnahmen (public/landing/raw/)
 * fertige Telefon-Mockups (public/landing/mockups/).
 *
 * Eingabe:  public/landing/raw/<ansicht>-<schema>-<sprache>.png
 * Ausgabe:  public/landing/mockups/<ansicht>-<schema>-<sprache>.webp
 *
 * Das Gehaeuse ist neutral: dunkles Schema bekommt ein dunkles Gehaeuse
 * (#1a1c22), helles Schema ein helles (#d4d6db). Die Ecken sind
 * durchsichtig, damit kein weisser Kasten im Slider steht.
 *
 * Usage:
 *   node scripts/build-phone-mockups-v2.mjs
 *   node scripts/build-phone-mockups-v2.mjs --only suche
 */
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, mkdirSync, rmSync } from "node:fs";

const RAW = "public/landing/raw";
const OUT = "public/landing/mockups";

/* Neutrale Gehaeusefarben je Schema. */
const BEZEL = {
  dark:  { body: "#1a1c22", inner: "#000" },
  light: { body: "#d4d6db", inner: "#fff" },
};

/* Bildgroesse im Slider: 740×1532 (2×) → echtes Bild 370×766. */
const W = 340;
const H = Math.round((W * 844) / 390);
const PAD = 15;
const RADIUS = 58;
const SCREEN_R = 46;

const onlyIdx = process.argv.indexOf("--only");
const only = onlyIdx > -1 ? process.argv[onlyIdx + 1] : null;

if (!existsSync(RAW)) {
  console.error(`Keine Rohaufnahmen in ${RAW}. Zuerst capture-landing-v2.mjs laufen lassen.`);
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });

const dateien = readdirSync(RAW).filter((f) => f.endsWith(".png"));

/* Extrahiere alle Kombinationen aus name-schema-locale. */
const kombinationen = dateien.map((f) => {
  const m = f.match(/^(.+)-(dark|light)-(de|it|en)\.png$/);
  return m ? { name: m[1], schema: m[2], locale: m[3], datei: f } : null;
}).filter(Boolean);

/* Filtere auf --only, falls gesetzt. */
const gefiltert = only
  ? kombinationen.filter((k) => k.name === only)
  : kombinationen;

if (gefiltert.length === 0) {
  console.error("Keine passenden Rohaufnahmen gefunden.");
  process.exit(1);
}

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});

for (const { name, schema, locale } of gefiltert) {
  const quelle = `${RAW}/${name}-${schema}-${locale}.png`;
  if (!existsSync(quelle)) continue;
  const c = BEZEL[schema];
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
  const png = `${OUT}/${name}-${schema}-${locale}.png`;
  const webp = `${OUT}/${name}-${schema}-${locale}.webp`;
  await p.screenshot({
    path: png,
    omitBackground: true,
    clip: { x: 0, y: 0, width: W + PAD * 2, height: H + PAD * 2 },
  });
  /* PNG nur als Zwischenformat: WebP ist bei gleicher Optik rund 90 % kleiner. */
  execFileSync("convert", [png, "-strip", "-quality", "82", webp]);
  rmSync(png, { force: true });
  await ctx.close();
  console.log(`  OK ${name}-${schema}-${locale}.webp`);
}

await browser.close();
console.log(`\nFERTIG — ${gefiltert.length} Mockups nach ${OUT}/`);