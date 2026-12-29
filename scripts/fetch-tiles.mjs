#!/usr/bin/env node
/**
 * Holt die Kartenkacheln aus dem Release-Asset nach `public/tiles/`.
 *
 * Warum nicht im Repo: die Datei ist ~60 MB und wird bei jedem neuen
 * OSM-Stand neu geschnitten. Als Git-Objekt waechst die History bei jedem
 * Refresh um die volle Groesse (Kacheln sind gzip, Delta-Kompression bringt
 * fast nichts). Als Release-Asset bleibt das Repo schlank und der Stand ist
 * trotzdem festgeschrieben — durch Tag *und* Pruefsumme hier.
 *
 * Laeuft als `predev`, `prebuild`, `prebuild:ci`, `pretest:e2e` und
 * `prepreview:map`; der Vercel-Build kommt ueber `npm run build` daran.
 *
 * Aufruf: node scripts/fetch-tiles.mjs [--force]
 */
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Release, in dem die Kacheln liegen (siehe `scripts/build-tiles.sh`). */
const TILES_URL =
  process.env.TILES_URL ??
  "https://github.com/openfugjoobot/fahrplan-suedtirol/releases/download/tiles-2026-12-22/alps.pmtiles";

/*
  Pruefsumme und Groesse des Assets. Beides wird geprueft, weil ein
  abgebrochener Download sonst als gueltige Datei durchgeht: MapLibre
  meldet bei einem kaputten Archiv nur "style loaded" und zeichnet eine
  leere Karte — im Browser sieht das aus wie ein Stilfehler.
*/
const TILES_SHA256 =
  "d5d8069c60c6af250ac7729f3a79eadd8022027fc42131f4820fe4689677cd08";
const TILES_BYTES = 63_016_129;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TARGET = path.join(ROOT, "public", "tiles", "alps.pmtiles");

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function vorhanden() {
  if (!existsSync(TARGET)) return false;
  /* Groesse zuerst: erspart das Hashen einer 60-MB-Datei bei jedem `npm run dev`. */
  if (statSync(TARGET).size !== TILES_BYTES) return false;
  return sha256(readFileSync(TARGET)) === TILES_SHA256;
}

function abbrechen(grund) {
  console.error(`[tiles] ${grund}`);
  console.error(`[tiles] Erwartet: ${TILES_URL}`);
  console.error("[tiles] Selbst schneiden: scripts/build-tiles.sh (siehe README)");
  process.exit(1);
}

const force = process.argv.includes("--force");

if (!force && vorhanden()) {
  console.log(`[tiles] public/tiles/alps.pmtiles ist aktuell (${TILES_BYTES} Bytes)`);
  process.exit(0);
}

console.log(`[tiles] lade ${TILES_URL}`);
let antwort;
try {
  antwort = await fetch(TILES_URL, { redirect: "follow" });
} catch (err) {
  abbrechen(`Download fehlgeschlagen: ${err.message}`);
}
if (!antwort.ok) abbrechen(`Download fehlgeschlagen: HTTP ${antwort.status}`);

const daten = Buffer.from(await antwort.arrayBuffer());
if (daten.byteLength !== TILES_BYTES) {
  abbrechen(`Groesse passt nicht: ${daten.byteLength} statt ${TILES_BYTES} Bytes`);
}
const summe = sha256(daten);
if (summe !== TILES_SHA256) abbrechen(`SHA256 passt nicht: ${summe}`);

mkdirSync(path.dirname(TARGET), { recursive: true });
/* Erst daneben schreiben, dann umbenennen — ein Abbruch hinterlaesst so keine
   halbe Datei, die beim naechsten Lauf als "vorhanden" durchginge. */
const zwischenstand = `${TARGET}.${process.pid}.tmp`;
writeFileSync(zwischenstand, daten);
renameSync(zwischenstand, TARGET);
/* Der Container laeuft als `node` (UID 1000), das Image kopiert `public/` als
   root. Mit der Standardmaske des Build-Rechners (077) waere die Datei 0600
   und der Dienst koennte sie nicht lesen — die Karte bliebe leer. */
chmodSync(TARGET, 0o644);

console.log(`[tiles] public/tiles/alps.pmtiles geschrieben (${TILES_BYTES} Bytes)`);
