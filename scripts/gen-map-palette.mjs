#!/usr/bin/env node
/**
 * Erzeugt die Kartenpaletten aus `src/styles/tokens.css`.
 *
 * Warum ein Generator: MapLibre malt in WebGL und versteht `var(--x)` nicht.
 * Die Karte braucht also Hex-Werte. Damit tokens.css trotzdem die einzige
 * Farbquelle bleibt (AGENTS.md: keine Farb-Literale ausserhalb tokens.css),
 * liest dieses Skript die `--map-*` Tokens und schreibt daraus
 * `src/components/map/styles/palette.generated.ts`.
 *
 * Aufruf:  node scripts/gen-map-palette.mjs
 *          node scripts/gen-map-palette.mjs --check   # nur pruefen, Exit 1 bei Abweichung
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const TOKENS = path.join(ROOT, "src/styles/tokens.css");
const OUT = path.join(ROOT, "src/components/map/styles/palette.generated.ts");
const OUT_THEME = path.join(ROOT, "src/styles/theme.generated.ts");

/** Tokens, die der Kartenstil braucht — Namen ohne `--map-` Prefix. */
const REQUIRED = [
  "land",
  "vegetation",
  "vegetation-soft",
  "urban",
  "water",
  "road",
  "road-major",
  "road-casing",
  "label",
  "label-muted",
  "label-halo",
  "boundary",
  "waterway-label",
  "stop",
  "stop-muted",
  "geofence",
  "geofence-active",
];

/**
 * Linienfarben der Haltestellen-Punkte. Sie stehen als `--line-*` in den
 * Tokens (nicht unter `--map-*`), weil sie auch die Badges der App faerben.
 * Die Vorschau braucht sie als Hex, weil MapLibre keine CSS-Variablen kennt.
 */
const LINE_TOKENS = ["line-train", "line-bus", "line-cable", "line-replacement", "line-walk"];

/**
 * Chrome der Karte, das NICHT theme-abhaengig ist: Umrandung der Linien,
 * Rand der Haltestellen-Punkte, Flaeche von Start/Ziel. Bewusst in beiden
 * Themes hell bzw. gleich — der Kartenstil folgt dem Karten-Thema, nicht dem
 * App-Theme, und diese Elemente sollen sich in beiden Faellen abheben.
 */
const CHROME_TOKENS = ["line-outline", "pin-stroke", "pin-surface"];

const css = readFileSync(TOKENS, "utf8");

/**
 * Liest die Bloecke `:root { … }` und `[data-theme="dark"] { … }`.
 * Bewusst simplem Parsing statt CSS-Parser: tokens.css hat eine flache
 * Struktur aus `--name: wert;`-Zeilen, und ein voller Parser waere fuer
 * diesen Zweck eine zusaetzliche Abhaengigkeit.
 */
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

function tokensOf(source, selector) {
  const body = block(source, selector);
  const map = {};
  for (const m of body.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))/g)) {
    map[m[1]] = m[2].trim();
  }
  return map;
}

const light = tokensOf(css, ":root");
const dark = tokensOf(css, '[data-theme="dark"]');

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

/*
  Map-Chrome steht nur in `:root` (kann aber per Theme ueberschrieben werden).
  Fehlt ein Chrome-Token, ist das ein Fehler wie bei den Kartenfarben.
*/
const chrome = Object.fromEntries(
  CHROME_TOKENS.map((n) => {
    const v = dark[`map-${n}`] ?? light[`map-${n}`];
    if (!v) throw new Error(`Token --map-${n} fehlt in tokens.css`);
    return [camel(n), v];
  }),
);

const missing = [];
for (const name of REQUIRED) {
  if (!light[`map-${name}`]) missing.push(`:root --map-${name}`);
  if (!dark[`map-${name}`]) missing.push(`[data-theme="dark"] --map-${name}`);
}
if (missing.length) {
  console.error("Fehlende Tokens:\n  " + missing.join("\n  "));
  process.exit(1);
}

const pick = (src) => ({
  ...Object.fromEntries(REQUIRED.map((n) => [camel(n), src[`map-${n}`]])),
  ...chrome,
  lines: Object.fromEntries(
    LINE_TOKENS.map((n) => [camel(n.replace(/^line-/, "")), src[n] ?? null]),
  ),
});

const rendered = `/**
 * GENERIERT — nicht bearbeiten.
 *
 * Quelle: src/styles/tokens.css (Tokens --map-*)
 * Erzeugt von: scripts/gen-map-palette.mjs
 *
 * MapLibre malt in WebGL und versteht keine CSS-Variablen; die Werte muessen
 * als Hex vorliegen. Dieser Umweg haelt tokens.css als einzige Farbquelle.
 */
export const LIGHT = ${JSON.stringify(pick(light), null, 2)} as const;

export const DARK = ${JSON.stringify(pick(dark), null, 2)} as const;

export type MapPalette = typeof LIGHT;
`;

const check = process.argv.includes("--check");

if (!light.brand) {
  console.error("Token --brand fehlt in :root (tokens.css)");
  process.exit(1);
}

/*
  `theme_color` und `background_color` im Manifest sowie `themeColor` im
  Layout koennen keine CSS-Variablen lesen — das Manifest ist JSON, das andere
  geht in einen Meta-Tag. Vorher stand `#0D7AAC` an drei Stellen von Hand, und
  niemand haette gemerkt, wenn eine davon zurueckblieb. Derselbe Generator
  schreibt deshalb auch diesen einen Wert.
*/
const themeRendered = `/**
 * GENERIERT — nicht bearbeiten.
 *
 * Quelle: src/styles/tokens.css (Token --brand)
 * Erzeugt von: scripts/gen-map-palette.mjs
 *
 * Manifest und themeColor im Layout koennen keine CSS-Variablen lesen.
 * Damit tokens.css die einzige Farbquelle bleibt, steht der Wert hier.
 */
export const THEME_COLOR = ${JSON.stringify(light.brand)};
`;

const outputs = [
  { file: OUT, rendered, name: "palette.generated.ts" },
  { file: OUT_THEME, rendered: themeRendered, name: "theme.generated.ts" },
];

const previousOf = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
};

const stale = outputs.filter(({ file, rendered }) => previousOf(file) !== rendered);

if (stale.length === 0) {
  console.log("palette.generated.ts und theme.generated.ts sind aktuell.");
  process.exit(0);
}

if (check) {
  console.error(
    `${stale.map((o) => o.name).join(", ")} veraltet — bitte \`node scripts/gen-map-palette.mjs\` ausfuehren.`,
  );
  process.exit(1);
}

for (const { file, rendered } of stale) {
  writeFileSync(file, rendered, "utf8");
  console.log(`geschrieben: ${path.relative(ROOT, file)}`);
}
