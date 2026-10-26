import { chromium } from "playwright";
import { readFileSync } from "fs";

/**
 * Baut aus einem App-Screenshot ein neutrales Telefon-Mockup.
 * Bild wird als data-URI eingebettet. Der Rahmen hat exakt das
 * Seitenverhaeltnis des Screenshots (390x844), damit nichts beschnitten
 * wird und kein leerer Streifen bleibt.
 */
const BEZEL = {
  dark:  { body: "#1b1b1e", edge: "#2c2c31", screen: "#0e1214" },
  light: { body: "#e8e8ea", edge: "#d2d2d6", screen: "#f4f6f7" },
};

const NAME = process.argv[2];
const THEME = process.argv[3];
const c = BEZEL[THEME];
const b64 = readFileSync(`public/landing/${NAME}-${THEME}.png`).toString("base64");

// Screen 360x779 (Verhaeltnis 390:844), Rand 11px rundum
const W = 360;
const H = Math.round((W * 844) / 390);

const b = await chromium.launch({ headless: true });
const ctx = await b.newContext({ viewport: { width: 460, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();

await p.setContent(`
<!doctype html><html><body style="margin:0;background:transparent">
<style>
  .frame {
    width: ${W + 22}px;
    height: ${H + 22}px;
    margin: 14px;
    border-radius: 40px;
    background: ${c.body};
    box-shadow: 0 0 0 2px ${c.edge}, 0 14px 36px rgba(0,0,0,.22);
    padding: 11px;
    box-sizing: border-box;
  }
  .screen {
    width: 100%; height: 100%;
    border-radius: 30px;
    overflow: hidden;
    background: ${c.screen};
  }
  .screen img {
    display: block;
    width: calc(100% - 6px);
    height: calc(100% - 6px);
    margin: 3px;
    object-fit: cover;
    object-position: top center;
    border-radius: 28px;
  }
</style>
<div class="frame"><div class="screen"><img src="data:image/png;base64,${b64}"></div></div>
</body></html>`, { waitUntil: "load" });

await p.waitForTimeout(350);
await p.locator(".frame").screenshot({ path: `/tmp/mock-${NAME}-${THEME}.png` });
await b.close();
