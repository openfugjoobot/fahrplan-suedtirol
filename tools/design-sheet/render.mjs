/**
 * Rendert das Design-Sheet als PDF.
 *
 * Ablauf: Vite-Dev-Server (echte Komponenten, echtes Tailwind, echte Schriften)
 * → Playwright öffnet die Seite → wartet auf Schriften und Bilder → druckt A4.
 *
 * Aufruf:
 *   npm run design:sheet              # schreibt docs/design/design-sheet.pdf
 *   npm run design:sheet -- --shots   # zusätzlich Seiten-PNGs in /tmp/opencode
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const outDir = path.join(repo, "docs/design");
const outFile = path.join(outDir, "design-sheet.pdf");
const shotsDir = "/tmp/opencode/design-sheet";
const wantShots = process.argv.includes("--shots");

const server = await createServer({ configFile: path.join(here, "vite.config.mjs") });
await server.listen();
const url = server.resolvedUrls?.local?.[0] ?? "http://127.0.0.1:5273/";
console.log(`Vite läuft auf ${url}`);

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--font-render-hinting=none"],
});

try {
  const page = await browser.newPage({ viewport: { width: 1240, height: 1754 }, deviceScaleFactor: 2 });
  page.on("console", (message) => {
    if (message.type() === "error") console.error(`[browser] ${message.text()}`);
  });
  page.on("pageerror", (error) => console.error(`[page] ${error.message}`));

  await page.goto(url, { waitUntil: "networkidle" });

  // Auf die Blätter warten (React ist im Browser gerendert).
  await page.waitForSelector(".sheet-page, .cover", { timeout: 60_000 });

  // Schriften und Bilder müssen fertig sein, sonst druckt Chromium Fallbacks.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images).map((image) =>
        image.complete ? Promise.resolve() : new Promise((resolve) => {
          image.addEventListener("load", resolve, { once: true });
          image.addEventListener("error", resolve, { once: true });
        }),
      ),
    );
  });
  await page.waitForTimeout(400);

  const pages = await page.locator(".sheet-page, .cover").count();
  console.log(`${pages} Seiten gefunden`);

  await mkdir(outDir, { recursive: true });
  await page.pdf({
    path: outFile,
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
    outline: true,
    tagged: true,
  });
  console.log(`PDF: ${outFile}`);

  if (wantShots) {
    await mkdir(shotsDir, { recursive: true });
    const count = await page.locator(".sheet-page, .cover").count();
    for (let index = 0; index < count; index += 1) {
      const shot = await page.locator(".sheet-page, .cover").nth(index).screenshot();
      await writeFile(path.join(shotsDir, `page-${String(index + 1).padStart(2, "0")}.png`), shot);
    }
    console.log(`PNGs: ${shotsDir}`);
  }
} finally {
  await browser.close();
  await server.close();
}
