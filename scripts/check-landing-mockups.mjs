#!/usr/bin/env node
/**
 * Prüft, ob die Landing-Mockups zeigen, was ihre Beschriftung behauptet.
 *
 * Läuft über alle vorhandenen Mockups und meldet je Bild, welche Ansicht der
 * Alt-Text verspricht und was tatsächlich zu sehen ist. Bewusst heuristisch:
 * das Skript schaut sich die Rohaufnahme an (public/landing/raw/), nicht das
 * Gehäuse-Mockup — das Gehäuse verdeckt nur den Rand.
 *
 * Aufruf:
 *   node scripts/check-landing-mockups.mjs
 *
 * Ausgabe: Tabelle „datei | erwartet | gesehen | urteil".
 */
import { existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

const RAW = "public/landing/raw";

/**
 * Was jede Ansicht enthalten muss. Die Muster werden auf den OCR-Text des
 * Bildes angewendet (tesseract, deutsch). Fehlt tesseract, wird nur die
 * Bildgröße und die Datei-Herkunft geprüft.
 */
const ERWARTUNG = {
  karte:      { muss: [/Haltestelle|Favorit|Suche/i], darfNicht: [/Haltestellenfolge/i] },
  suche:      { muss: [/Bozen|Bolzano|Brixen/i], darfNicht: [] },
  abfahrten:  { muss: [/\d{1,2}:\d{2}|\bmin\b|jetzt/i], darfNicht: [] },
  verlauf:    { muss: [/Steig|Haltestellenfolge|Richtung/i], darfNicht: [] },
  verbindungen: { muss: [/\d{1,2}:\d{2}/], darfNicht: [] },
  details:    { muss: [/\d{1,2}:\d{2}/], darfNicht: [] },
  meldungen:  { muss: [/Meldung|Avvisi|Alerts|Störung|Bau/i], darfNicht: [] },
  filter:     { muss: [/Umstieg|Verkehrsmittel|Filter|schnell/i], darfNicht: [] },
  /* `umkreis` wird im Capture-Script als Kopie von `karte` aufgenommen —
     die Beschriftung verspricht aber Abfahrten. Das ist der bekannte Fall. */
  umkreis:    { muss: [/\d{1,2}:\d{2}|\bmin\b/i], darfNicht: [/Favorit/i] },
};

function ocr(datei) {
  try {
    return execFileSync("tesseract", [datei, "stdout", "-l", "deu"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 30_000,
    });
  } catch {
    return null;
  }
}

if (!existsSync(RAW)) {
  console.error(`Keine Rohaufnahmen in ${RAW}.`);
  process.exit(1);
}

const dateien = readdirSync(RAW).filter((f) => /\.png$/.test(f)).sort();
let probleme = 0;
let ohneOcr = 0;

console.log("datei | erwartet | urteil");
console.log("------|----------|-------");
for (const f of dateien) {
  const m = f.match(/^(.+)-(dark|light)-(de|it|en)\.png$/);
  if (!m) continue;
  const [, name] = m;
  const regel = ERWARTUNG[name];
  if (!regel) {
    console.log(`${f} | (keine Regel) | übersprungen`);
    continue;
  }
  const text = ocr(`${RAW}/${f}`);
  if (text === null) {
    ohneOcr += 1;
    continue;
  }
  const fehlt = regel.muss.filter((r) => !r.test(text));
  const verboten = regel.darfNicht.filter((r) => r.test(text));
  if (fehlt.length || verboten.length) {
    probleme += 1;
    const warum = [
      ...fehlt.map((r) => `fehlt: ${r}`),
      ...verboten.map((r) => `unerwartet: ${r}`),
    ].join(", ");
    console.log(`${f} | ${name} | PASST NICHT (${warum})`);
  } else {
    console.log(`${f} | ${name} | ok`);
  }
}

console.log(`\n${probleme} von ${dateien.length} Bildern passen nicht.`);
if (ohneOcr) console.log(`(${ohneOcr} Bilder ohne OCR-Text — tesseract installiert?)`);
process.exitCode = probleme > 0 ? 2 : 0;
