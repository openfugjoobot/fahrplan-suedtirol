/**
 * Wächter-Tests für die Android-Komponentenmatrix.
 *
 * Jeder Fall baut eine eigene Projektwurzel unter `/tmp/opencode` — die Tests
 * fassen weder das Repo noch den echten Matrixstand an. Nur der letzte Fall
 * prüft die eingecheckte Matrix, weil genau das der Wächter im Alltag ist.
 *
 * Aufruf: node --test scripts/__tests__/check-android-component-map.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { validateAndroidComponentMap } from "../check-android-component-map.mjs";
import { renderAndroidComponentMap } from "../render-android-component-map.mjs";

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SCRATCH = "/tmp/opencode";

/** Eine vollständige, gültige Zeile; einzelne Felder werden je Test ersetzt. */
function entry(file, overrides = {}) {
  return {
    file,
    module: "Beispiel",
    group: "Grundlagen",
    usage: "Wird im Beispielbildschirm gerendert.",
    task: "Zeigt einen Beispielinhalt.",
    category: "standard",
    compose: "Compose-Entsprechung im Beispiel.",
    custom: "Kein individueller Anteil.",
    webDecision: "keep",
    phase: "later",
    states: ["Ruhezustand", "Aktiver Zustand"],
    behavior: ["Der Zustand bleibt beim Wechsel erhalten."],
    responsive: "Eine Spalte bis 600 dp, zwei darüber.",
    accessibility: ["Bedienelemente tragen einen sichtbaren Namen."],
    tests: "Beispieltest im Android-Projekt.",
    ...overrides,
  };
}

/** Legt eine Projektwurzel mit Komponentendateien, JSON und Markdown an. */
function buildProject(components, files = []) {
  mkdirSync(SCRATCH, { recursive: true });
  const root = mkdtempSync(join(SCRATCH, "android-map-"));
  const matrix = { stand: "2026-12-29", components };
  mkdirSync(join(root, "docs/design"), { recursive: true });
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), "export function Beispiel() { return null; }\n");
  }
  writeFileSync(
    join(root, "docs/design/android-component-map.json"),
    `${JSON.stringify(matrix, null, 2)}\n`,
  );
  writeFileSync(
    join(root, "docs/design/android-component-map.md"),
    renderAndroidComponentMap(matrix),
  );
  return root;
}

/** Datei anlegen, ohne die Matrixzeile zu ändern. */
function addComponentFile(root, file) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), "export function Beispiel() { return null; }\n");
}

test("meldet eine Produktions-TSX ohne Matrixeintrag als missing", () => {
  const root = buildProject([]);
  addComponentFile(root, "src/components/ui/Unlisted.tsx");

  assert.deepEqual(validateAndroidComponentMap(root), [
    "missing:src/components/ui/Unlisted.tsx",
  ]);
});

test("meldet einen Matrixeintrag ohne Datei als stale", () => {
  const root = buildProject([entry("src/components/ui/Gone.tsx")]);

  assert.deepEqual(validateAndroidComponentMap(root), [
    "stale:src/components/ui/Gone.tsx",
  ]);
});

test("meldet doppelte Dateien als duplicate", () => {
  const file = "src/components/ui/Double.tsx";
  const root = buildProject([entry(file), entry(file)], [file]);

  assert.deepEqual(validateAndroidComponentMap(root), [`duplicate:${file}`]);
});

test("meldet ungültige Kategorien", () => {
  const file = "src/components/ui/Bad.tsx";
  const root = buildProject([entry(file, { category: "komisch" })], [file]);

  assert.deepEqual(validateAndroidComponentMap(root), [
    `invalid-category:${file}:komisch`,
  ]);
});

test("meldet ungültige Web-Entscheidungen", () => {
  const file = "src/components/ui/Bad.tsx";
  const root = buildProject(
    [entry(file, { webDecision: "portieren" })],
    [file],
  );

  assert.deepEqual(validateAndroidComponentMap(root), [
    `invalid-web-decision:${file}:portieren`,
  ]);
});

test("meldet ungültige Phasen", () => {
  const file = "src/components/ui/Bad.tsx";
  const root = buildProject([entry(file, { phase: "irgendwann" })], [file]);

  assert.deepEqual(validateAndroidComponentMap(root), [
    `invalid-phase:${file}:irgendwann`,
  ]);
});

test("Landing- und PWA-Dateien gelten als not-applicable, nicht als fehlend", () => {
  const landing = "src/components/landing/Showcase.tsx";
  const pwa = "src/components/pwa/Install.tsx";
  const root = buildProject(
    [
      entry(landing, {
        module: "Showcase",
        group: "PWA/Plattform",
        category: "not-applicable",
        compose: "Kein Gegenstück: Marketingfläche der Website.",
        webDecision: "not-applicable",
        phase: "not-applicable",
      }),
      entry(pwa, {
        module: "Install",
        group: "PWA/Plattform",
        category: "not-applicable",
        compose: "Kein Gegenstück: Installation übernimmt Google Play.",
        webDecision: "not-applicable",
        phase: "not-applicable",
      }),
    ],
    [landing, pwa],
  );

  assert.deepEqual(validateAndroidComponentMap(root), []);
});

test("not-applicable verlangt not-applicable für Web-Entscheidung und Phase", () => {
  const file = "src/components/landing/Showcase.tsx";
  const root = buildProject(
    [
      entry(file, {
        category: "not-applicable",
        webDecision: "keep",
        phase: "not-applicable",
      }),
    ],
    [file],
  );

  assert.deepEqual(validateAndroidComponentMap(root), [
    `invalid-not-applicable:${file}`,
  ]);
});

test("eine reine native Zeile darf nicht auf not-applicable stehen", () => {
  const file = "src/components/ui/Native.tsx";
  const root = buildProject(
    [entry(file, { webDecision: "not-applicable", phase: "vertical-slice" })],
    [file],
  );

  assert.deepEqual(validateAndroidComponentMap(root), [
    `invalid-not-applicable:${file}`,
  ]);
});

test("meldet fehlende Pflichtfelder", () => {
  const file = "src/components/ui/Incomplete.tsx";
  const withoutCategory = entry(file);
  delete withoutCategory.category;
  const root = buildProject([withoutCategory], [file]);

  assert.deepEqual(validateAndroidComponentMap(root), [
    `missing-field:${file}:category`,
  ]);
});

test("meldet leere Zustandslisten als empty-field", () => {
  const file = "src/components/ui/Empty.tsx";
  const root = buildProject([entry(file, { states: [] })], [file]);

  assert.deepEqual(validateAndroidComponentMap(root), [
    `empty-field:${file}:states`,
  ]);
});

test("meldet abweichendes Markdown als markdown-drift", () => {
  const file = "src/components/ui/Drift.tsx";
  const root = buildProject([entry(file)], [file]);
  writeFileSync(
    join(root, "docs/design/android-component-map.md"),
    "# von Hand getippt\n",
  );

  assert.deepEqual(validateAndroidComponentMap(root), ["markdown-drift"]);
});

test("meldet fehlendes Markdown als markdown-missing", () => {
  const file = "src/components/ui/NoMarkdown.tsx";
  const root = buildProject([entry(file)], [file]);
  rmSync(join(root, "docs/design/android-component-map.md"));

  assert.deepEqual(validateAndroidComponentMap(root), ["markdown-missing"]);
});

test("ignoriert Testdateien unter __tests__", () => {
  const file = "src/components/ui/Real.tsx";
  const root = buildProject([entry(file)], [file]);
  addComponentFile(root, "src/components/ui/__tests__/Real.test.tsx");

  assert.deepEqual(validateAndroidComponentMap(root), []);
});

test("die eingecheckte Matrix deckt alle Produktionsdateien genau einmal ab", () => {
  assert.deepEqual(validateAndroidComponentMap(REPO_ROOT), []);
});
