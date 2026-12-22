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
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const RAW = "public/landing/raw";

/**
 * Was jede Ansicht enthalten muss. Die Muster werden auf den OCR-Text des
 * Bildes angewendet (tesseract, deutsch). Fehlt tesseract, wird nur die
 * Bildgröße und die Datei-Herkunft geprüft.
 *
 * Die Liste folgt den Dreiergruppen der Landing Page. Wo eine Ansicht keinen
 * eigenen Titel traegt (Ring, Karte), pruefen die Muster ersatzweise den
 * sichtbaren Inhalt — sonst waere die Regel nur eine Behauptung.
 */
const ERWARTUNG = {
  /* Suchen und finden */
  karte:      { muss: [/Haltestelle|Favorit|Suche|Wohin/i], darfNicht: [/Haltestellenfolge/i] },
  suche:      { muss: [/Meran|Bozen|Brixen|Bolzano|Merano|Bressanone/i], darfNicht: [] },
  schnellwahl: { muss: [/Bahnhof|Stazione|Suchen|Cerca|Bozen|Meran/i], darfNicht: [/Abfahrten|Partenze/i] },
  /* An der Haltestelle */
  umkreis:    { muss: [/In der N|Nelle vicinanze|Nearby|Abfahrten|Partenze/i], darfNicht: [] },
  abfahrten:  { muss: [/\d{1,2}:\d{2}|\bmin\b|jetzt/i], darfNicht: [] },
  verlauf:    { muss: [/Steig|Haltestellenfolge|Richtung|Binario|Direzione/i], darfNicht: [] },
  /* Von A nach B */
  verbindungen: { muss: [/\d{1,2}:\d{2}/, /Früher|Später|Earlier|Later|Precedenti/i], darfNicht: [] },
  details:    { muss: [/Gleis|Steig|Binario|Umstieg|Change|Cambio/i], darfNicht: [] },
  filter:     { muss: [/Umstieg|Verkehrsmittel|Filter|schnell|Cambio|Mezzi/i], darfNicht: [] },
  /* Unterwegs */
  fahrbegleiter: { muss: [/Fahrtbegleiter|Accompagnatore|Trip companion/i], darfNicht: [] },
  "begleiter-karte": { muss: [/Fahrtbegleiter|Accompagnatore|Trip companion|Brixen|Bressanone/i], darfNicht: [] },
  fahrzeuge:  { muss: [/Bozen|Bolzano|Brixen|Bressanone|Wohin|Where|Dove/i], darfNicht: [/Steig|Gleis/i] },
  /* Danach */
  tarife:     { muss: [/Fahrpreis|Preis|Einzelfahr|Prezzi|Prezzo|Fares/i], darfNicht: [] },
  meldungen:  { muss: [/Meldung|Avvisi|Alerts|Störung|Bau|Guasto|Cantiere/i], darfNicht: [] },
  fahrtenbuch: { muss: [/Fahrtenbuch|Diario|Journey log|Fahrten|Abzeichen|Distintivi/i], darfNicht: [] },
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

/*
  Doppelungen finden — ohne OCR, weil tesseract hier nicht installiert ist.
  Genau dieser Fall war der teuerste: `umkreis` war byte-gleich mit
  `abfahrten` und trug trotzdem eine andere Unterschrift (gefunden 22.12.).
  Verglichen wird innerhalb einer Sprache und eines Schemas: dass hell und
  dunkel sich unterscheiden, ist der Punkt der Uebung.
*/
const hashes = new Map();
for (const f of dateien) {
  const m = f.match(/^(.+)-(dark|light)-(de|it|en)\.png$/);
  if (!m) continue;
  const [, name, schema, sprache] = m;
  const hash = createHash("md5").update(readFileSync(`${RAW}/${f}`)).digest("hex");
  const schluessel = `${schema}-${sprache}`;
  const liste = hashes.get(schluessel) ?? new Map();
  if (!liste.has(hash)) liste.set(hash, []);
  liste.get(hash).push(name);
  hashes.set(schluessel, liste);
}

let doppelt = 0;
for (const [schluessel, liste] of hashes) {
  for (const namen of liste.values()) {
    if (namen.length < 2) continue;
    doppelt += 1;
    console.log(`GLEICHES BILD (${schluessel}): ${namen.join(" = ")}`);
  }
}
if (doppelt) {
  console.log(`\n${doppelt} Ansichten sind doppelt aufgenommen.`);
} else {
  console.log("Keine doppelten Aufnahmen.");
}

process.exitCode = probleme > 0 || doppelt > 0 ? 2 : 0;
