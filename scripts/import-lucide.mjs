#!/usr/bin/env node
/**
 * Importiert eine kuratierte Auswahl aus lucide-static (ISC) als TypeScript-Map.
 *
 * Aufruf:
 *   npm pack lucide-static  ->  nach /tmp/lucide entpacken
 *   node scripts/import-lucide.mjs /tmp/lucide/package/icons
 *
 * Ergebnis: src/components/ui/lucide.ts mit innerem SVG-Markup je Icon.
 * Die Datei wird eingecheckt; das Icon-Paket ist keine Laufzeit-Abhängigkeit.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ICON_NAMES = [
  // Suche & Formular
  // Darstellung (Hell/Dunkel/System)
  "sun", "moon", "monitor", "contrast",
  "search", "map-pin", "arrow-up-down", "clock", "rotate-ccw", "filter", "x", "plus", "minus", "chevron-down", "chevron-up", "chevron-right",
  "sliders-horizontal", "calendar", "settings-2", "settings",
  // Verkehrsmittel
  "train-front", "tram-front", "bus", "bus-front", "cable-car", "footprints", "bike", "ship",
  // Verbindung & Detail
  "arrow-right", "arrow-left", "arrow-left-right", "arrow-up-right", "share-2", "timer", "repeat", "route",
  "circle", "circle-dot", "circle-check", "ban", "triangle-alert", "corner-down-right",
  // Abfahrten / Status
  "radio", "signal", "wifi-off", "circle-alert", "accessibility", "arrow-up", "arrow-down",
  // Meldungen
  "megaphone", "construction", "traffic-cone", "arrow-down-up", "wrench", "cloud-rain", "snowflake",
  "info", "external-link",
  // Karte & Shell
  "layers", "locate-fixed", "map", "compass", "menu", "star", "star-filled", "history", "heart", "phone", "globe", "radar", "house", "road",
  "book", "a-large-small",
];

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node scripts/import-lucide.mjs <path-to-lucide-icons>");
  process.exit(1);
}

/** Nur die inneren Knoten behalten, Attribute normalisieren. */
function innerMarkup(svg) {
  const body = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return body
    .replace(/\s+/g, " ")
    .replace(/>\s+</g, "><")
    .trim();
}

const entries = [];
const missing = [];
for (const name of ICON_NAMES) {
  try {
    const svg = readFileSync(join(dir, `${name}.svg`), "utf8");
    entries.push(`  ${JSON.stringify(name)}: ${JSON.stringify(innerMarkup(svg))},`);
  } catch {
    missing.push(name);
  }
}

const out = `/**
 * Lucide (https://lucide.dev) Icons, ISC License — Copyright (c) Lucide Contributors.
 * Nur die Pfade der verwendeten Icons, importiert durch scripts/import-lucide.mjs.
 * Strichstärke, Farbe und Größe setzt der <Icon />-Wrapper.
 */
export const LUCIDE_ICONS = {
${entries.join("\n")}
} as const;

export type LucideName = keyof typeof LUCIDE_ICONS;
`;

writeFileSync(new URL("../src/components/ui/lucide.ts", import.meta.url), out);
if (missing.length) console.warn("nicht gefunden:", missing.join(", "));
console.log(`${entries.length} Icons geschrieben.`);
