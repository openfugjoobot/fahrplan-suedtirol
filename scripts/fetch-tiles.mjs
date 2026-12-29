#!/usr/bin/env node
/**
 * Holt die Kartenkacheln aus dem Release-Asset nach `public/tiles/`.
 *
 * Warum nicht im Repo: die Datei ist ~80 MB und wird bei jedem neuen
 * OSM-Stand neu geschnitten. Als Git-Objekt waechst die History bei jedem
 * Refresh um die volle Groesse (Kacheln sind gzip, Delta-Kompression bringt
 * fast nichts). Als Release-Asset bleibt das Repo schlank und der Stand ist
 * trotzdem festgeschrieben — durch Tag, Pruefsumme und die Kopfdaten unten.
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

/*
  Release, in dem die Kacheln liegen (siehe `scripts/build-tiles.sh`). Der
  Dateiname traegt den OSM-Stand mit: so kollidiert kein neuer Stand mit dem
  CDN-Cache eines alten Downloads (am 29.12. lag eine 404 auf dem Pfad
  `/alps.pmtiles`, obwohl das Asset da war).
*/
const TILES_URL =
  process.env.TILES_URL ??
  "https://github.com/openfugjoobot/fahrplan-suedtirol/releases/download/tiles-2026-12-22-alpen/alps.pmtiles";

/* Pruefsumme und Groesse des Assets: ein abgebrochener Download faellt damit auf. */
const TILES_SHA256 =
  "0656094c8ccb5f11a5a5925de1b9013eb2a653485292ffb359bdd55f320e8ea5";
const TILES_BYTES = 597_898_246;

/*
  Kopfdaten des Archivs. Die Pruefsumme allein reicht nicht: ein Schnitt mit
  falschem Ausschnitt hat die richtige Groesse und den richtigen Hash — er ist
  nur inhaltlich falsch. Am 29.12. fehlte ganz Suedtirol suedlich von 46,4
  (Neumarkt, Salurn, Unterland), die Karte blieb dort leer, und weder Build
  noch Tests merkten etwas.
*/
const ERWARTET = {
  minLon: 9.0,
  minLat: 45.3,
  maxLon: 12.6,
  maxLat: 48.3,
  maxZoom: 14,
};

/*
  Orte, die im Ausschnitt liegen muessen. Jede Kante des bisherigen Schnitts
  hat hier einen Vertreter: Salurn (Sueden), Neumarkt (Unterland), Reschen
  (Westen), Sillian (Osten), Brenner (Norden) — dazu die Ziele, die in der
  Auskunft auftauchen: Trento, Innsbruck, Verona, Brescia, Mailand, Muenchen.
  Wer den Ausschnitt enger zieht, faellt hier beim ersten Build auf.
*/
const ORTE = [
  ["Salurn", 11.21, 46.24],
  ["Neumarkt", 11.27, 46.31],
  ["Bozen", 11.35, 46.5],
  ["Meran", 11.16, 46.67],
  ["Brenner", 11.5, 47.0],
  ["Reschen", 10.5, 46.83],
  ["Sillian", 12.35, 46.75],
  ["Trento", 11.12, 46.07],
  ["Innsbruck", 11.39, 47.27],
  ["Verona", 10.99, 45.44],
  ["Brescia", 10.22, 45.54],
  ["Mailand", 9.19, 45.46],
  ["Muenchen", 11.58, 48.14],
];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TARGET = path.join(ROOT, "public", "tiles", "alps.pmtiles");

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function abbrechen(grund, hinweis = true) {
  console.error(`[tiles] ${grund}`);
  if (hinweis) {
    console.error(`[tiles] Erwartet: ${TILES_URL}`);
    console.error("[tiles] Selbst schneiden: scripts/build-tiles.sh (siehe README)");
  }
  process.exit(1);
}

/** PMTiles-Kopf (127 Bytes) lesen; Layout laut Spezifikation v3. */
function kopf(daten) {
  if (daten.byteLength < 127) abbrechen("Datei ist zu kurz fuer einen PMTiles-Kopf", false);
  if (daten.toString("latin1", 0, 7) !== "PMTiles") {
    abbrechen("kein PMTiles-Archiv (Magic Bytes fehlen)", false);
  }
  return {
    specVersion: daten.readUInt8(7),
    minZoom: daten.readUInt8(100),
    maxZoom: daten.readUInt8(101),
    minLon: daten.readInt32LE(102) / 1e7,
    minLat: daten.readInt32LE(106) / 1e7,
    maxLon: daten.readInt32LE(110) / 1e7,
    maxLat: daten.readInt32LE(114) / 1e7,
  };
}

/**
 * Ausschnitt pruefen. Gibt die Kopfdaten zurueck und bricht ab, wenn sie nicht
 * zu `scripts/build-tiles.sh` passen.
 */
function pruefeKopf(daten) {
  const h = kopf(daten);
  if (h.specVersion !== 3) abbrechen(`Archiv ist Spec v${h.specVersion}, erwartet v3`, false);

  const nah = (a, b) => Math.abs(a - b) < 1e-6;
  const passt =
    nah(h.minLon, ERWARTET.minLon) &&
    nah(h.minLat, ERWARTET.minLat) &&
    nah(h.maxLon, ERWARTET.maxLon) &&
    nah(h.maxLat, ERWARTET.maxLat) &&
    h.maxZoom === ERWARTET.maxZoom;
  if (!passt) {
    abbrechen(
      "Ausschnitt passt nicht zum erwarteten Schnitt: " +
        `lon ${h.minLon}..${h.maxLon}, lat ${h.minLat}..${h.maxLat}, maxzoom ${h.maxZoom} ` +
        `(erwartet ${ERWARTET.minLon}..${ERWARTET.maxLon} / ${ERWARTET.minLat}..${ERWARTET.maxLat}, ` +
        `maxzoom ${ERWARTET.maxZoom})`,
      false,
    );
  }

  const draussen = ORTE.filter(
    ([, lon, lat]) =>
      lon < h.minLon || lon > h.maxLon || lat < h.minLat || lat > h.maxLat,
  );
  if (draussen.length) {
    abbrechen(
      `Orte fehlen im Ausschnitt: ${draussen.map(([name]) => name).join(", ")}`,
      false,
    );
  }

  return h;
}

function liesUndPruefe() {
  if (!existsSync(TARGET)) return null;
  /* Groesse zuerst: erspart das Hashen im Fehlerfall, nicht aber das Hashen
     im Normalfall — ohne Hash wuerde eine fremde Datei durchgehen. */
  if (statSync(TARGET).size !== TILES_BYTES) return null;
  const daten = readFileSync(TARGET);
  if (sha256(daten) !== TILES_SHA256) return null;
  pruefeKopf(daten);
  return daten;
}

const force = process.argv.includes("--force");

if (!force && liesUndPruefe()) {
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
  abbrechen(`Groesse passt nicht: ${daten.byteLength} statt ${TILES_BYTES} Bytes`, false);
}
const summe = sha256(daten);
if (summe !== TILES_SHA256) abbrechen(`SHA256 passt nicht: ${summe}`, false);
const h = pruefeKopf(daten);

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

console.log(
  `[tiles] public/tiles/alps.pmtiles geschrieben (${TILES_BYTES} Bytes, ` +
    `z${h.minZoom}-${h.maxZoom}, lon ${h.minLon}..${h.maxLon}, lat ${h.minLat}..${h.maxLat})`,
);
