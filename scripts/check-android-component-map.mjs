#!/usr/bin/env node
/**
 * Wächter der Android-Komponentenmatrix.
 *
 * Prüft drei Dinge gegeneinander: die echten Produktionsdateien unter
 * `src/components`, das JSON und das daraus generierte Markdown. Ein
 * Produktions-TSX ohne Zeile ist `missing`, eine Zeile ohne Datei `stale`;
 * doppelte Dateien, ungültige Enums, unvollständige Zeilen und abweichendes
 * Markdown sind ebenfalls Fehler.
 *
 * `validateAndroidComponentMap(root)` liefert alle Verstöße als Strings;
 * eine leere Liste bedeutet gültig. Die Funktion ist rein lesend, damit Tests
 * beliebige Projektwurzeln unter `/tmp/opencode` prüfen können.
 *
 * Aufruf: npm run check:android-map
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  GROUP_ORDER,
  MAP_JSON,
  MAP_MD,
  renderAndroidComponentMap,
} from "./render-android-component-map.mjs";

export const CATEGORIES = new Set([
  "standard",
  "branded",
  "domain",
  "platform",
  "not-applicable",
]);

export const WEB_DECISIONS = new Set([
  "keep",
  "align-mobile",
  "redesign-shared",
  "not-applicable",
]);

export const PHASES = new Set([
  "vertical-slice",
  "search",
  "map",
  "companion",
  "later",
  "not-applicable",
]);

const REQUIRED_TEXT = [
  "file",
  "module",
  "group",
  "usage",
  "task",
  "category",
  "compose",
  "custom",
  "webDecision",
  "phase",
  "responsive",
  "tests",
];

const REQUIRED_LISTS = ["states", "behavior", "accessibility"];

/** Alle produktiven TSX unter `src/components`, ohne `__tests__`. */
export function productionComponents(root) {
  const base = join(root, "src", "components");
  if (!existsSync(base)) return [];
  const gefunden = [];

  const lauf = (dir) => {
    for (const eintrag of readdirSync(dir, { withFileTypes: true })) {
      const voll = join(dir, eintrag.name);
      if (eintrag.isDirectory()) {
        if (eintrag.name === "__tests__" || eintrag.name === "node_modules") {
          continue;
        }
        lauf(voll);
        continue;
      }
      if (!eintrag.isFile()) continue;
      if (!eintrag.name.endsWith(".tsx")) continue;
      if (eintrag.name.endsWith(".test.tsx")) continue;
      gefunden.push(relative(root, voll).split(sep).join("/"));
    }
  };

  lauf(base);
  return gefunden.sort();
}

function text(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function liste(value) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((eintrag) => text(eintrag))
  );
}

/**
 * Prüft eine Projektwurzel. `root` ist das Verzeichnis, das `src/` und
 * `docs/design/` enthält — im Repo die Wurzel, im Test eine Kopie unter
 * `/tmp/opencode`.
 */
export function validateAndroidComponentMap(root = process.cwd()) {
  const fehler = [];
  const jsonPfad = join(root, MAP_JSON);
  const mdPfad = join(root, MAP_MD);

  if (!existsSync(jsonPfad)) return [`json-missing:${MAP_JSON}`];

  let map;
  try {
    map = JSON.parse(readFileSync(jsonPfad, "utf8"));
  } catch (error) {
    return [`json-invalid:${error instanceof Error ? error.message : String(error)}`];
  }

  const components = map?.components;
  if (!Array.isArray(components)) return ["json-invalid:components"];

  const dateien = productionComponents(root);
  const vorhanden = new Set(dateien);
  const gesehen = new Map();

  for (const entry of components) {
    const datei = text(entry?.file) ? entry.file : "<ohne-datei>";

    for (const feld of REQUIRED_TEXT) {
      if (!text(entry?.[feld])) {
        fehler.push(`missing-field:${datei}:${feld}`);
      }
    }
    for (const feld of REQUIRED_LISTS) {
      if (entry?.[feld] === undefined) {
        fehler.push(`missing-field:${datei}:${feld}`);
      } else if (!liste(entry[feld])) {
        fehler.push(`empty-field:${datei}:${feld}`);
      }
    }

    if (gesehen.has(datei)) {
      fehler.push(`duplicate:${datei}`);
    } else {
      gesehen.set(datei, entry);
    }

    if (text(entry?.category) && !CATEGORIES.has(entry.category)) {
      fehler.push(`invalid-category:${datei}:${entry.category}`);
    }
    if (text(entry?.group) && !GROUP_ORDER.includes(entry.group)) {
      fehler.push(`invalid-group:${datei}:${entry.group}`);
    }
    if (text(entry?.webDecision) && !WEB_DECISIONS.has(entry.webDecision)) {
      fehler.push(`invalid-web-decision:${datei}:${entry.webDecision}`);
    }
    if (text(entry?.phase) && !PHASES.has(entry.phase)) {
      fehler.push(`invalid-phase:${datei}:${entry.phase}`);
    }

    /*
      `not-applicable` ist keine Ausrede pro Feld: Eine Zeile ohne natives
      Gegenstück muss das in allen drei Achsen sagen. Umgekehrt darf sich eine
      portierte Komponente nicht vor der Phase drücken.
    */
    if (text(entry?.category) && text(entry?.webDecision) && text(entry?.phase)) {
      const ohneGegenstueck = entry.category === "not-applicable";
      const achsenOhne = [
        entry.webDecision === "not-applicable",
        entry.phase === "not-applicable",
      ].filter(Boolean).length;
      if ((ohneGegenstueck && achsenOhne !== 2) || (!ohneGegenstueck && achsenOhne > 0)) {
        fehler.push(`invalid-not-applicable:${datei}`);
      }
    }
  }

  for (const datei of dateien) {
    if (!gesehen.has(datei)) fehler.push(`missing:${datei}`);
  }
  for (const datei of gesehen.keys()) {
    if (!vorhanden.has(datei)) fehler.push(`stale:${datei}`);
  }

  if (!existsSync(mdPfad)) {
    fehler.push("markdown-missing");
  } else {
    const ist = readFileSync(mdPfad, "utf8").replace(/\r\n/g, "\n");
    const soll = renderAndroidComponentMap(map).replace(/\r\n/g, "\n");
    if (ist !== soll) fehler.push("markdown-drift");
  }

  return fehler;
}

const here = dirname(fileURLToPath(import.meta.url));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(here, "..");
  const fehler = validateAndroidComponentMap(root);
  if (fehler.length) {
    console.error(`Android-Komponentenmatrix: ${fehler.length} Verstöße`);
    for (const eintrag of fehler) console.error(`  - ${eintrag}`);
    process.exit(1);
  }
  console.log(
    `Android-Komponentenmatrix: ${productionComponents(root).length} Produktionsdateien, JSON und Markdown in Ordnung.`,
  );
}
