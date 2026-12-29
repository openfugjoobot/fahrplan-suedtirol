#!/usr/bin/env node
/**
 * Erzeugt `GeneratedColors.kt` aus `src/styles/tokens.css`.
 *
 * Warum ein Generator: Compose kann keine CSS-Variablen lesen, und von Hand
 * gepflegte Farben waeren eine zweite Markenquelle. Damit `tokens.css` die
 * einzige bleibt (AGENTS.md), liest dieses Skript die semantischen Farb-Tokens
 * beider Themes und schreibt daraus die Kotlin-Datei. Eine Aenderung im Web
 * ohne neue Generierung faellt im Test `ThemeTest` und in `--check` auf.
 *
 * Aufruf:  npm run gen:android-theme
 *          npm run gen:android-theme -- --check   # nur pruefen, Exit 1 bei Abweichung
 *          node scripts/generate-android-theme.mjs --tokens=<pfad> --out=<pfad>
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DEFAULT_TOKENS = path.join(ROOT, "src/styles/tokens.css");
const DEFAULT_OUT = path.join(
  ROOT,
  "android/app/src/main/java/com/fugjoo/fahrplan/ui/theme/GeneratedColors.kt",
);

/**
 * Pflicht-Tokens in BEIDEN Themes. Was hier fehlt, bricht die Generierung ab —
 * eine halbe Palette waere schlimmer als ein Fehler. Kartenfarben (`--map-*`)
 * fehlen bewusst: die Karte ist nicht Teil des vertikalen Prototyps.
 */
export const REQUIRED_TOKENS = [
  // Marke
  "brand",
  "brand-strong",
  "brand-soft",
  "brand-light",
  "brand-faded",
  // Text
  "ink",
  "ink-muted",
  // Flaechen
  "surface",
  "canvas",
  "line",
  "border-strong",
  // Status
  "delay",
  "delay-soft",
  "on-delay",
  "cancel",
  "on-cancel",
  "ok",
  // Linien nach Verkehrsmittel
  "on-line",
  "line-train",
  "line-bus",
  "line-cable",
  "line-replacement",
  "line-walk",
  "line-tram",
  // Systemleiste und Abdunklung unter Dialogen
  "chrome-color",
  "scrim",
];

const LIGHT_SELECTOR = ":root";
const DARK_SELECTOR = '[data-theme="dark"]';

/** Kommentare entfernen, damit Farbliterale in Prosa nicht als Token gelten. */
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function block(source, selector) {
  const start = source.indexOf(selector);
  if (start === -1) throw new Error(`Block ${selector} nicht gefunden`);
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error(`Block ${selector} nicht geschlossen`);
}

function colorsOf(source, selector) {
  const map = new Map();
  for (const m of block(source, selector).matchAll(
    /--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))/g,
  )) {
    map.set(m[1], m[2].trim());
  }
  return map;
}

/**
 * Farbwert als ARGB-Kotlin-Literal. `#rgb`, `#rrggbb`, `#rrggbbaa` und
 * `rgb()/rgba()` werden unterstuetzt; alles andere ist ein Fehler, damit kein
 * stiller Fallback entsteht.
 */
export function colorLiteral(value, token) {
  const argb = (a, r, g, b) =>
    `Color(0x${`${a}${r}${g}${b}`.toUpperCase()})`;
  const unsupported = () =>
    new Error(`Token --${token}: ${value} ist kein unterstuetzter Farbwert`);

  const hex = /^#([0-9a-fA-F]{3,8})$/.exec(value);
  if (hex) {
    const digits = hex[1];
    const expand = (s) =>
      s
        .split("")
        .map((c) => c + c)
        .join("");
    if (digits.length === 3) return argb("FF", ...expand(digits));
    if (digits.length === 6) return argb("FF", ...digits.match(/../g));
    if (digits.length === 8) {
      const [r, g, b, a] = digits.match(/../g);
      return argb(a, r, g, b);
    }
    throw unsupported();
  }

  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(
    value,
  );
  if (!rgb) throw unsupported();
  const channel = (raw, name) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 255) {
      throw new Error(`Token --${token}: ${name} in ${value} liegt nicht zwischen 0 und 255`);
    }
    return Math.round(n).toString(16).padStart(2, "0");
  };
  const alphaRaw = rgb[4] === undefined ? 1 : Number(rgb[4]);
  if (!Number.isFinite(alphaRaw) || alphaRaw < 0 || alphaRaw > 1) {
    throw new Error(`Token --${token}: Alpha in ${value} liegt nicht zwischen 0 und 1`);
  }
  const alpha = Math.round(alphaRaw * 255).toString(16).padStart(2, "0");
  return argb(alpha, channel(rgb[1], "Rot"), channel(rgb[2], "Gruen"), channel(rgb[3], "Blau"));
}

/** `line-train` → `LineTrain`. */
export function propertyName(token) {
  return token
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function entries(colors, themeLabel) {
  const missing = REQUIRED_TOKENS.filter((token) => !colors.has(token));
  if (missing.length) {
    const list = missing.map((token) => `--${token}`).join(", ");
    throw new Error(`Pflicht-Tokens fehlen in ${themeLabel}: ${list}`);
  }
  return REQUIRED_TOKENS.map((token) => ({
    name: propertyName(token),
    literal: colorLiteral(colors.get(token), token),
  }));
}

/**
 * Rendert die Kotlin-Datei. Deterministisch: gleicher Text hinein, gleicher
 * Text hinaus — ohne Zeitstempel und ohne Sortierung nach Zufall.
 */
export function renderGeneratedColors(tokensCss) {
  if (typeof tokensCss !== "string" || tokensCss.trim() === "") {
    throw new Error("tokens.css ist leer");
  }
  const source = stripComments(tokensCss);
  if (!source.includes(LIGHT_SELECTOR)) throw new Error(`Block ${LIGHT_SELECTOR} nicht gefunden`);
  if (!source.includes(DARK_SELECTOR)) throw new Error(`Block ${DARK_SELECTOR} nicht gefunden`);

  const light = entries(colorsOf(source, LIGHT_SELECTOR), LIGHT_SELECTOR);
  const dark = entries(colorsOf(source, DARK_SELECTOR), DARK_SELECTOR);

  const render = (values, indent) =>
    values.map(({ name, literal }) => `${indent}val ${name} = ${literal}`).join("\n");

  return `package com.fugjoo.fahrplan.ui.theme

import androidx.compose.ui.graphics.Color

/**
 * GENERIERT — nicht bearbeiten.
 *
 * Quelle: src/styles/tokens.css (semantische Farb-Tokens beider Themes)
 * Erzeugt von: scripts/generate-android-theme.mjs
 *
 * Das Web ist die Markenquelle: die nativen Farben entstehen aus denselben
 * Tokens, damit es keine zweite, von Hand gepflegte Palette gibt. Nach einer
 * Token-Aenderung \`npm run gen:android-theme\` ausfuehren.
 */
object GeneratedColors {
${render(light, "  ")}

  /** Dunkler Satz — \`[data-theme="dark"]\` in tokens.css. */
  object Dark {
${render(dark, "    ")}
  }
}
`;
}

function argValue(args, flag) {
  const withEquals = args.find((arg) => arg.startsWith(`${flag}=`));
  if (withEquals) return withEquals.slice(flag.length + 1);
  const index = args.indexOf(flag);
  if (index !== -1 && args[index + 1] && !args[index + 1].startsWith("--")) return args[index + 1];
  return null;
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const tokensPath = path.resolve(argValue(args, "--tokens") ?? DEFAULT_TOKENS);
  const outPath = path.resolve(argValue(args, "--out") ?? DEFAULT_OUT);

  let tokensCss;
  try {
    tokensCss = readFileSync(tokensPath, "utf8");
  } catch {
    console.error(`tokens.css nicht lesbar: ${tokensPath}`);
    process.exit(1);
  }

  let rendered;
  try {
    rendered = renderGeneratedColors(tokensCss);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  let previous = null;
  try {
    previous = readFileSync(outPath, "utf8");
  } catch {
    previous = null;
  }

  if (previous === rendered) {
    console.log(`${path.relative(ROOT, outPath)} ist aktuell.`);
    process.exit(0);
  }

  if (check) {
    console.error(
      `${path.relative(ROOT, outPath)} veraltet — bitte \`npm run gen:android-theme\` ausfuehren.`,
    );
    process.exit(1);
  }

  writeFileSync(outPath, rendered, "utf8");
  console.log(`geschrieben: ${path.relative(ROOT, outPath)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main();
}
