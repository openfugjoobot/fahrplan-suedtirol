#!/usr/bin/env node
/**
 * Screenshots der Landing Page aufnehmen — je Sprache und je Farbschema.
 *
 * Ergebnis: `public/landing/mockups/<ansicht>-<schema>-<sprache>.png`
 *   schema:   light | dark
 *   sprache:  de | it | en
 *
 * Aufruf (Dev-Server muss laufen, Standardport 3200):
 *   node scripts/capture-landing-v2.mjs
 *   BASE=http://127.0.0.1:3200 node scripts/capture-landing-v2.mjs
 *
 * Warum je Sprache: die Landing Page zeigt die Screenshots in der Sprache des
 * Abschnitts. Mit deutschen Bildern auf `/it/landing` stand die halbe Oberfläche
 * auf Deutsch (gemeldet 31.10.).
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3200";
const OUT = "public/landing/mockups";
const VIEWPORT = { width: 390, height: 844 };
const SPRACHEN = ["de", "it", "en"];
const SCHEMATA = ["light", "dark"];

/* Pfad der Auskunft je Sprache — muss zu `APP_PATH` in `src/i18n/config.ts` passen. */
const APP = { de: "/de/fahrplan", it: "/it/orari", en: "/en/timetable" };

/* Woerter, mit denen die Skripte die Felder fuellen. */
const WOERTER = {
  de: { start: "Bozen", ziel: "Brixen", suche: "Meldungen" },
  it: { start: "Bolzano", ziel: "Bressanone", suche: "Avvisi" },
  en: { start: "Bolzano", ziel: "Brixen", suche: "Alerts" },
};

async function aufnehmen(name, page, schema, sprache) {
  await page.waitForTimeout(1200);
  const datei = `${OUT}/${name}-${schema}-${sprache}.png`;
  await page.screenshot({ path: datei });
  console.log(`  ${datei}`);
}

/** Erstes Vorschlagselement waehlen (die Liste nutzt role=option). */
async function waehleVorschlag(page) {
  const opt = page.locator('[role="option"]').first();
  if (await opt.isVisible({ timeout: 5000 }).catch(() => false)) {
    await opt.click();
    await page.waitForTimeout(2500);
    return true;
  }
  return false;
}

async function lauf(browser, sprache, schema) {
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: schema, locale: sprache === "de" ? "de-DE" : sprache === "it" ? "it-IT" : "en-GB" });
  const page = await ctx.newPage();
  const app = `${BASE}${APP[sprache]}`;
  const w = WOERTER[sprache];

  console.log(`\n=== ${sprache} / ${schema} ===`);

  /* --- Karte + Suche: Startansicht --- */
  await page.goto(app, { waitUntil: "networkidle", timeout: 45_000 });
  await page.waitForTimeout(5000);
  await aufnehmen("karte", page, schema, sprache);
  await aufnehmen("umkreis", page, schema, sprache); // dieselbe Ansicht, anderer Name (Kompatibilitaet)

  const from = page.getByRole("combobox").first();
  await from.click();
  await page.waitForTimeout(400);
  await from.fill(w.start);
  await page.waitForTimeout(2500);
  await aufnehmen("suche", page, schema, sprache);
  await waehleVorschlag(page);

  /* --- Abfahrten der gewaehlten Haltestelle --- */
  await page.waitForTimeout(3000);
  await aufnehmen("abfahrten", page, schema, sprache);

  /* --- Fahrzeugverlauf: erste Abfahrtszeile --- */
  const zeile = page.locator("[role=option], li button").filter({ hasText: /^\d{1,2}:\d{2}/ }).first();
  if (await zeile.isVisible({ timeout: 3000 }).catch(() => false)) {
    await zeile.click();
    await page.waitForTimeout(3500);
    await aufnehmen("verlauf", page, schema, sprache);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }

  /* --- Meldungen --- */
  const meld = page.locator("header button").filter({ hasText: new RegExp(w.suche, "i") }).first();
  if (await meld.isVisible({ timeout: 2000 }).catch(() => false)) {
    await meld.click();
    await page.waitForTimeout(3000);
    await aufnehmen("meldungen", page, schema, sprache);
    await meld.click();
    await page.waitForTimeout(800);
  }

  /* --- Verbindungssuche --- */
  await page.goto(app, { waitUntil: "networkidle", timeout: 45_000 });
  await page.waitForTimeout(4000);
  const f2 = page.getByRole("combobox").first();
  await f2.click();
  await f2.fill(w.start);
  await page.waitForTimeout(2500);
  await waehleVorschlag(page);
  const t2 = page.getByRole("combobox").nth(1);
  await t2.click();
  await t2.fill(w.ziel);
  await page.waitForTimeout(2500);
  await waehleVorschlag(page);
  await page.waitForTimeout(4000);
  await aufnehmen("verbindungen", page, schema, sprache);

  /* --- Verbindungsdetail --- */
  const res = page.locator("li").filter({ hasText: /\d{1,2}:\d{2}/ }).first();
  if (await res.isVisible({ timeout: 4000 }).catch(() => false)) {
    await res.click();
    await page.waitForTimeout(3500);
    await aufnehmen("details", page, schema, sprache);
  }

  /* --- Filter --- */
  const filter = page.locator("header button, form button").filter({ hasText: /Filter/i }).first();
  if (await filter.isVisible({ timeout: 2000 }).catch(() => false)) {
    await filter.click();
    await page.waitForTimeout(2000);
    await aufnehmen("filter", page, schema, sprache);
  }

  await ctx.close();
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  for (const sprache of SPRACHEN) {
    for (const schema of SCHEMATA) {
      try {
        await lauf(browser, sprache, schema);
      } catch (fehler) {
        console.error(`  FEHLER ${sprache}/${schema}:`, fehler.message);
      }
    }
  }
  await browser.close();
  console.log("\nFERTIG");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
