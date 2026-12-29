import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { REQUIRED_TOKENS, renderGeneratedColors } from "../generate-android-theme.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SCRIPT = path.join(ROOT, "scripts/generate-android-theme.mjs");
const SCRATCH = path.join("/tmp/opencode", "generate-android-theme");

/**
 * Baut eine Tokens-Datei mit allen Pflicht-Tokens in beiden Themes. Einzelne
 * Werte lassen sich ueberschreiben, `omit` entfernt ein Token gezielt, damit
 * die Fehlerpfade pruefbar sind.
 */
function tokensCss({ light = {}, dark = {}, omit = [] } = {}) {
  const line = (theme, token, value) =>
    omit.includes(`${theme}:${token}`) ? "" : `  --${token}: ${value};`;
  const lightBody = REQUIRED_TOKENS.map((token) =>
    line("light", token, light[token] ?? (token === "scrim" ? "rgba(15, 28, 34, 0.30)" : "#123456")),
  )
    .filter(Boolean)
    .join("\n");
  const darkBody = REQUIRED_TOKENS.map((token) =>
    line("dark", token, dark[token] ?? (token === "scrim" ? "rgba(0, 0, 0, 0.55)" : "#654321")),
  )
    .filter(Boolean)
    .join("\n");
  return `:root {\n${lightBody}\n}\n\n[data-theme="dark"] {\n${darkBody}\n}\n`;
}

test("Brand des hellen Themes wird zu Color(0xFF0D7AAC)", () => {
  const out = renderGeneratedColors(tokensCss({ light: { brand: "#0D7AAC" } }));
  assert.match(out, /^ {2}val Brand = Color\(0xFF0D7AAC\)$/m);
});

test("RGBA-Token wird mit Alpha als ARGB geschrieben", () => {
  const out = renderGeneratedColors(tokensCss({ light: { scrim: "rgba(15, 28, 34, 0.30)" } }));
  assert.match(out, /^ {2}val Scrim = Color\(0x4D0F1C22\)$/m);
});

test("dunkler Satz steht im eigenen Block und behaelt seine Werte", () => {
  const out = renderGeneratedColors(
    tokensCss({ light: { brand: "#0D7AAC" }, dark: { brand: "#58AEDA", surface: "#161B1E" } }),
  );
  const darkBlock = out.slice(out.indexOf("object Dark"));
  assert.match(darkBlock, /^ {4}val Brand = Color\(0xFF58AEDA\)$/m);
  assert.match(darkBlock, /^ {4}val Surface = Color\(0xFF161B1E\)$/m);
});

test("fehlendes Pflicht-Token im hellen Theme ist ein Fehler", () => {
  assert.throws(
    () => renderGeneratedColors(tokensCss({ omit: ["light:brand"] })),
    /brand.*:root|:root.*brand/i,
  );
});

test("fehlendes Pflicht-Token im dunklen Theme ist ein Fehler", () => {
  assert.throws(
    () => renderGeneratedColors(tokensCss({ omit: ["dark:line-train"] })),
    /line-train/,
  );
});

test("die Ausgabe ist deterministisch", () => {
  const css = tokensCss();
  assert.equal(renderGeneratedColors(css), renderGeneratedColors(css));
});

test("die echte tokens.css erzeugt Marke und dunklen Satz", () => {
  const css = readFileSync(path.join(ROOT, "src/styles/tokens.css"), "utf8");
  const out = renderGeneratedColors(css);
  assert.match(out, /^ {2}val Brand = Color\(0xFF0D7AAC\)$/m);
  assert.match(out, /^object GeneratedColors \{$/m);
  assert.match(out, /^ {2}object Dark \{$/m);
  const darkBlock = out.slice(out.indexOf("object Dark"));
  assert.match(darkBlock, /^ {4}val Brand = Color\(0xFF58AEDA\)$/m);
});

test("--check meldet veraltete Ausgabe ohne zu schreiben", () => {
  mkdirSync(SCRATCH, { recursive: true });
  const dir = mkdtempSync(path.join(SCRATCH, "check-"));
  const tokens = path.join(dir, "tokens.css");
  const out = path.join(dir, "GeneratedColors.kt");
  writeFileSync(tokens, tokensCss());
  writeFileSync(out, "// veraltet\n");

  const result = spawnSync(process.execPath, [SCRIPT, "--check", `--tokens=${tokens}`, `--out=${out}`], {
    encoding: "utf8",
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /GeneratedColors\.kt/);
  assert.equal(readFileSync(out, "utf8"), "// veraltet\n");
});

test("--check ist still, wenn die Ausgabe aktuell ist", () => {
  mkdirSync(SCRATCH, { recursive: true });
  const dir = mkdtempSync(path.join(SCRATCH, "current-"));
  const tokens = path.join(dir, "tokens.css");
  const out = path.join(dir, "GeneratedColors.kt");
  writeFileSync(tokens, tokensCss());

  const write = spawnSync(process.execPath, [SCRIPT, `--tokens=${tokens}`, `--out=${out}`], {
    encoding: "utf8",
  });
  assert.equal(write.status, 0);
  assert.ok(existsSync(out));

  const check = spawnSync(process.execPath, [SCRIPT, "--check", `--tokens=${tokens}`, `--out=${out}`], {
    encoding: "utf8",
  });
  assert.equal(check.status, 0);
});
