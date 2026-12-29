#!/usr/bin/env node
/**
 * Kopiert die Vertrags-Fixtures zum Android-Client.
 *
 * `contracts/fixtures/*.json` sind die öffentliche Antwort der API, wie der
 * Web-Test `src/efa/__tests__/contractFixtures.test.ts` sie festhält. Android
 * prüft seinen Mapper gegen genau diese Bytes — nicht gegen eine zweite,
 * handgepflegte Kopie. Deshalb gibt es zwei Ziele:
 *
 *   android/app/src/test/resources/contracts/   gleicher Name, für Unit-Tests
 *   android/app/src/debug/res/raw/              Punkte → Unterstriche, für die App
 *
 * Der zweite Name ist keine Kosmetik: Android-Ressourcennamen dürfen keine
 * Punkte enthalten. `connections.ok.json` heisst dort `connections_ok.json`,
 * bytegleich.
 *
 * Aufruf:  npm run sync:contract-fixtures
 *          npm run sync:contract-fixtures -- --check   # nur prüfen, Exit 1 bei Abweichung
 *          node scripts/sync-contract-fixtures.mjs --root=<pfad>
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

export const FIXTURE_DIR = "contracts/fixtures";
export const TEST_RESOURCES_DIR = "android/app/src/test/resources/contracts";
export const RAW_DIR = "android/app/src/debug/res/raw";

/**
 * Android-Ressourcenname einer Fixture: `connections.ok.json` →
 * `connections_ok.json`.
 *
 * Bewusst streng: eine Fixture mit Großbuchstaben, Leerzeichen oder Bindestrich
 * wäre auf dem Gerät nicht adressierbar (aapt2 lehnt sie ab). Der Fehler soll
 * hier auffallen, nicht im Gradle-Build.
 */
export function rawName(fixtureName) {
  const name = String(fixtureName ?? "");
  if (name !== path.basename(name) || name.startsWith(".")) {
    throw new Error(`Rohname: "${name}" ist kein reiner Dateiname`);
  }
  const base = name.endsWith(".json") ? name.slice(0, -".json".length) : name;
  const raw = `${base.replaceAll(".", "_")}.json`;
  if (!/^[a-z][a-z0-9_]*\.json$/.test(raw)) {
    throw new Error(
      `Rohname: "${name}" ergibt "${raw}" — erlaubt sind nur Kleinbuchstaben, Ziffern und Unterstriche`,
    );
  }
  return raw;
}

function readFixtures(root) {
  const dir = path.join(root, FIXTURE_DIR);
  if (!existsSync(dir)) throw new Error(`Fixture-Verzeichnis fehlt: ${FIXTURE_DIR}`);
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => ({ name, bytes: readFileSync(path.join(dir, name)) }));
}

/** Alle Zieldateien, die aus den Fixtures entstehen müssen. */
function expectedTargets(fixtures) {
  const targets = [];
  const seen = new Map();
  const add = (rel, bytes, source) => {
    const previous = seen.get(rel);
    if (previous) {
      throw new Error(`Rohname: "${rel}" entsteht aus zwei Fixtures (${previous}, ${source})`);
    }
    seen.set(rel, source);
    targets.push({ rel, bytes, source });
  };
  for (const fixture of fixtures) {
    add(`${TEST_RESOURCES_DIR}/${fixture.name}`, fixture.bytes, fixture.name);
    add(`${RAW_DIR}/${rawName(fixture.name)}`, fixture.bytes, fixture.name);
  }
  return targets;
}

function jsonFilesIn(root, relDir) {
  const dir = path.join(root, relDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => `${relDir}/${name}`);
}

/**
 * Vergleicht Fixtures und Ziele, ohne zu schreiben.
 * `problems` ist eine sortierte Liste aus `missing:`, `differ:` und `stale:`.
 */
export function planSync({ root = ROOT } = {}) {
  const fixtures = readFixtures(root);
  const targets = expectedTargets(fixtures);
  const problems = [];

  for (const target of targets) {
    const file = path.join(root, target.rel);
    if (!existsSync(file)) {
      problems.push(`missing:${target.rel}`);
      continue;
    }
    if (!readFileSync(file).equals(target.bytes)) problems.push(`differ:${target.rel}`);
  }

  const expected = new Set(targets.map((target) => target.rel));
  const stale = [...jsonFilesIn(root, TEST_RESOURCES_DIR), ...jsonFilesIn(root, RAW_DIR)].filter(
    (rel) => !expected.has(rel),
  );
  for (const rel of stale) problems.push(`stale:${rel}`);

  return { fixtures, targets, problems: problems.sort(), stale };
}

/**
 * Schreibt fehlende und abweichende Kopien und räumt veraltete auf.
 * Mit `check: true` wird nichts angefasst — dann meldet `problems`, was fehlt.
 */
export function syncContractFixtures({ root = ROOT, check = false } = {}) {
  const plan = planSync({ root });
  const written = [];
  const removed = [];

  if (!check) {
    for (const target of plan.targets) {
      const file = path.join(root, target.rel);
      const current = existsSync(file) ? readFileSync(file) : null;
      if (current !== null && current.equals(target.bytes)) continue;
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, target.bytes);
      written.push(target.rel);
    }
    for (const rel of plan.stale) {
      rmSync(path.join(root, rel), { force: true });
      removed.push(rel);
    }
  }

  const after = check ? plan : planSync({ root });
  return { ok: after.problems.length === 0, problems: after.problems, written, removed };
}

function main(argv) {
  const check = argv.includes("--check");
  const rootArg = argv.find((arg) => arg.startsWith("--root="));
  const root = rootArg ? path.resolve(rootArg.slice("--root=".length)) : ROOT;

  try {
    const result = syncContractFixtures({ root, check });
    for (const rel of result.written) console.log(`geschrieben: ${rel}`);
    for (const rel of result.removed) console.log(`entfernt:    ${rel}`);
    for (const problem of result.problems) console.log(problem);
    if (!result.ok) {
      console.error(
        check
          ? "Vertrags-Fixtures sind nicht synchron — npm run sync:contract-fixtures"
          : "Vertrags-Fixtures bleiben unvollstaendig",
      );
      return 1;
    }
    if (check) console.log("Vertrags-Fixtures sind synchron.");
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  process.exitCode = main(process.argv.slice(2));
}
