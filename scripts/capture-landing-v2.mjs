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
const OUT = "public/landing/raw";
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

/**
 * Erste echte Abfahrtszeile antippen und zurueckmelden, ob es geklappt hat.
 *
 * Kriterium ist die Uhrzeit im Text: die Zeilen der Abfahrtsliste beginnen mit
 * „11:16", „2 min" oder „jetzt"; Kopfzeilen und Knoepfe tragen keine. Ein fester
 * Selektor auf `li` traf zuletzt die Favoritenzeile und oeffnete nichts
 * (gemessen 31.10.).
 */
async function klickAbfahrtszeile(page) {
  const kandidaten = page.locator(".fp-sheet button").filter({ hasText: /(^|\s)(jetzt|\d+\s*min|\d{1,2}:\d{2})/ });
  const n = await kandidaten.count();
  for (let i = 0; i < Math.min(n, 6); i += 1) {
    const k = kandidaten.nth(i);
    if (!(await k.isVisible().catch(() => false))) continue;
    await k.click().catch(() => {});
    await page.waitForTimeout(2500);
    /* Verlauf offen? Der Kopf nennt die Linie und „Haltestellenfolge" o. ae. */
    const offen = await page.locator(".fp-sheet").filter({ hasText: /Steig|Halt|Richtung/i }).count().catch(() => 0);
    if (offen > 1) return true;
  }
  return false;
}

/** Alle Blätter schliessen (Escape, dann Zurueck-Knopf, wenn vorhanden). */
async function zurueck(page) {
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(600);
  const zurueckKnopf = page.locator(".fp-sheet button").filter({ hasText: /Zurück|Indietro|Back/i }).first();
  if (await zurueckKnopf.isVisible({ timeout: 800 }).catch(() => false)) {
    await zurueckKnopf.click().catch(() => {});
    await page.waitForTimeout(800);
  }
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
  /* Karten-Controls ausblenden: Kompass (N), Massstab, Attribution,
     Issue-Overlay — das sind Bedienelemente, die im Marketing-Screenshot
     stoeren (31.10.). */
  await page.addStyleTag({ content: `
    .maplibregl-ctrl, .maplibregl-ctrl-attrib { display: none !important; }
    /* Next.js Dev-Overlay (N 1 Issue etc.) — nur im Dev-Server sichtbar */
    nextjs-portal, .nextjs-toast, [data-nextjs-dialog],
    #__next-build-watcher, .nextjs-container-errors,
    .nextjs-static-indicator-toast-icon,
    [data-nextjs-router-announcer] + * { display: none !important; }
  `});
  await page.waitForTimeout(300);
  await aufnehmen("karte", page, schema, sprache);
  await aufnehmen("umkreis", page, schema, sprache); // dieselbe Ansicht, anderer Name (Kompatibilitaet)

  const from = page.getByRole("combobox").first();
  await from.click();
  await page.waitForTimeout(400);
  await from.fill(w.start);
  await page.waitForTimeout(2500);
  /* Vorschlagsliste schliessen, damit kein weisser Kasten im Screenshot bleibt (31.10.). */
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(600);
  await aufnehmen("suche", page, schema, sprache);
  /* Feld erneut anklicken, damit die Vorschlaege fuer den naechsten Schritt wieder da sind. */
  await from.click().catch(() => {});
  await page.waitForTimeout(400);
  await waehleVorschlag(page);

  /* --- Abfahrten der gewaehlten Haltestelle --- */
  await page.waitForTimeout(3000);
  await aufnehmen("abfahrten", page, schema, sprache);

  /* --- Fahrzeugverlauf: eine Abfahrtszeile im Blatt antippen --- */
  const verlauf = await klickAbfahrtszeile(page);
  if (verlauf) {
    await page.waitForTimeout(4000);
    await aufnehmen("verlauf", page, schema, sprache);
    await zurueck(page);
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

  /* --- Verbindungsdetail: erste Trefferzeile --- */
  const treffer = page.locator(".fp-sheet button").filter({ hasText: /\d{1,2}:\d{2}/ });
  if ((await treffer.count()) > 0) {
    await treffer.first().click();
    await page.waitForTimeout(4000);
    await aufnehmen("details", page, schema, sprache);
  }

  /*
    Filter: der Knopf steckt in der Maske und ist nur sichtbar, wenn sie offen
    ist. Auf dem Telefon klappt sie nach der Suche zu — deshalb hier zuerst
    aufweiten (Tipp auf die Suchkarte).
  */
  const aufweiten = page.locator("form[data-search-form]").first();
  if (await aufweiten.isVisible({ timeout: 1500 }).catch(() => false)) {
    await aufweiten.click({ position: { x: 40, y: 20 } }).catch(() => {});
    await page.waitForTimeout(900);
  }
  const filter = page.locator('button[aria-label*="ilter" i], button[aria-label*="iltri" i]').first();
  if (await filter.isVisible({ timeout: 2500 }).catch(() => false)) {
    await filter.click();
    await page.waitForTimeout(2500);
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
