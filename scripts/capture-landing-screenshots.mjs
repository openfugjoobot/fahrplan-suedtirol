#!/usr/bin/env node
/**
 * Nimmt die Screenshots für die Landing Page auf:
 * - ohne PWA-Installationsbanner (URL-Parameter `nobanner`)
 * - in hellem und dunklem Modus
 *
 * Vorbedingung: Dev-Server läuft auf :3000.
 * Ausgabe: public/landing/<name>-dark.png, public/landing/<name>-light.png
 */
import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const THEMES = ["dark", "light"];
const VIEWPORT = { width: 390, height: 844 };

/** Welche Seiten aufnehmen. */
const SEITEN = [
  { pfad: "/de/abfahrten/66000468?nobanner", name: "abfahrten" },
  { pfad: "/de/fahrt/run?stop=66000468&line=132&trip=T-132-20261025-14-30-0-2-0&time=14%3A30&date=2026-10-25&nobanner", name: "verlauf" },
  {
    pfad: "/de/verbindungen?from=66000036&to=66001194&nobanner",
    name: "verbindungen",
  },
  // Zweites Bild: Detailansicht der ersten Verbindung
  {
    pfad: "/de/fahrt?from=66000036&to=66001194&nobanner",
    name: "verbindungen-details",
  },
  {
    pfad: "/de/details?stop=66000468&line=132&dest=Bozen&nobanner",
    name: "details",
  },
  { pfad: "/de/meldungen?nobanner", name: "meldungen" },
];

async function main() {
  const browser = await chromium.launch({ headless: true });

  for (const { pfad, name } of SEITEN) {
    for (const thema of THEMES) {
      const context = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: 2,
        colorScheme: thema,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();

      try {
        console.log(`  ${name} (${thema}) …`);
        await page.goto(`${BASE}${pfad}`, { waitUntil: "networkidle", timeout: 30000 });

        // Warte, dass die Karte / Daten geladen sind
        await page.waitForTimeout(3000);

        // Schließe evtl. Overlays
        for (const sel of ["[data-testid=install-bar]", ".fp-messages-panel"]) {
          const el = await page.$(sel);
          if (el) await page.evaluate((s) => document.querySelector(s)?.remove(), sel);
        }

        await page.waitForTimeout(1500);

        await page.screenshot({
          path: `public/landing/${name}-${thema}.png`,
          fullPage: false,
        });
        console.log(`    ✓ ${name}-${thema}.png`);
      } catch (err) {
        console.error(`    ✗ ${name} (${thema}): ${err.message}`);
      } finally {
        await context.close();
      }
    }
  }

  await browser.close();
  console.log("Fertig.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});