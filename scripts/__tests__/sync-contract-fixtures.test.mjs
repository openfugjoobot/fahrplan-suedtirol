import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  RAW_DIR,
  TEST_RESOURCES_DIR,
  rawName,
  syncContractFixtures,
} from "../sync-contract-fixtures.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SCRIPT = path.join(ROOT, "scripts/sync-contract-fixtures.mjs");
const SCRATCH = path.join("/tmp/opencode", "sync-contract-fixtures");

/**
 * Frische Projektwurzel mit den Fixtures, die der Test braucht. Der Sync
 * arbeitet ausschliesslich relativ zur Wurzel, damit die Tests nie die echten
 * Android-Ressourcen anfassen.
 */
function scratchRoot(fixtures = { "connections.ok.json": '{"a":1}\n', "stops.ok.json": '{"b":2}\n' }) {
  mkdirSync(SCRATCH, { recursive: true });
  const root = mkdtempSync(path.join(SCRATCH, "root-"));
  for (const [name, content] of Object.entries(fixtures)) {
    write(root, `contracts/fixtures/${name}`, content);
  }
  return root;
}

function write(root, rel, content) {
  const target = path.join(root, rel);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function read(root, rel) {
  return readFileSync(path.join(root, rel), "utf8");
}

function exists(root, rel) {
  try {
    readFileSync(path.join(root, rel));
    return true;
  } catch {
    return false;
  }
}

function cli(root, ...args) {
  return spawnSync(process.execPath, [SCRIPT, `--root=${root}`, ...args], { encoding: "utf8" });
}

test("Rohname ersetzt genau die Punkte durch Unterstriche", () => {
  assert.equal(rawName("connections.ok.json"), "connections_ok.json");
  assert.equal(rawName("stops.ok.json"), "stops_ok.json");
});

test("Rohname lehnt Pfade und unzulaessige Zeichen ab", () => {
  for (const name of ["../connections.ok.json", "Connections.ok.json", "stop finder.ok.json", ".hidden.json", "a-b.json"]) {
    assert.throws(() => rawName(name), /Rohname/, `erwartet Fehler fuer ${name}`);
  }
});

test("Sync schreibt bytegleiche Kopien in Testressourcen und Rohressourcen", () => {
  const root = scratchRoot();
  const result = syncContractFixtures({ root, check: false });
  assert.deepEqual(result.problems, []);
  assert.equal(read(root, `${TEST_RESOURCES_DIR}/connections.ok.json`), '{"a":1}\n');
  assert.equal(read(root, `${RAW_DIR}/connections_ok.json`), '{"a":1}\n');
  assert.equal(read(root, `${RAW_DIR}/stops_ok.json`), '{"b":2}\n');
});

test("--check schreibt nichts und meldet eine abweichende Rohkopie", () => {
  const root = scratchRoot();
  syncContractFixtures({ root, check: false });
  write(root, `${RAW_DIR}/stops_ok.json`, '{"b":3}\n');

  const result = syncContractFixtures({ root, check: true });
  assert.equal(result.ok, false);
  assert.ok(
    result.problems.some((problem) => problem.startsWith("differ:") && problem.includes("stops_ok.json")),
    `erwartet differ:, bekommen ${result.problems.join(", ")}`,
  );
  // Nur pruefen, nicht reparieren.
  assert.equal(read(root, `${RAW_DIR}/stops_ok.json`), '{"b":3}\n');
});

test("--check meldet eine fehlende Testressource", () => {
  const root = scratchRoot();
  syncContractFixtures({ root, check: false });
  rmSync(path.join(root, `${TEST_RESOURCES_DIR}/stops.ok.json`));

  const result = syncContractFixtures({ root, check: true });
  assert.equal(result.ok, false);
  assert.ok(result.problems.includes(`missing:${TEST_RESOURCES_DIR}/stops.ok.json`));
});

test("veraltete Rohkopie wird gemeldet und beim Schreiben entfernt", () => {
  const root = scratchRoot();
  syncContractFixtures({ root, check: false });
  write(root, `${RAW_DIR}/vehicles_ok.json`, "{}\n");

  const checked = syncContractFixtures({ root, check: true });
  assert.equal(checked.ok, false);
  assert.ok(checked.problems.includes(`stale:${RAW_DIR}/vehicles_ok.json`));
  assert.equal(exists(root, `${RAW_DIR}/vehicles_ok.json`), true, "check darf nichts loeschen");

  syncContractFixtures({ root, check: false });
  assert.equal(exists(root, `${RAW_DIR}/vehicles_ok.json`), false);
});

test("unzulaessiger Fixture-Name bricht mit klarer Meldung ab", () => {
  const root = scratchRoot({ "Stop-Finder.ok.json": "{}\n" });
  assert.throws(() => syncContractFixtures({ root, check: true }), /Rohname/);
});

test("zwei Fixtures mit demselben Rohziel sind ein Fehler", () => {
  const root = scratchRoot({ "stops.ok.json": '{"a":1}\n', "stops_ok.json": '{"b":2}\n' });
  assert.throws(() => syncContractFixtures({ root, check: true }), /zwei Fixtures/);
});

test("CLI: --check haelt den Exitcode 1 bei Abweichung und 0 nach dem Schreiben", () => {
  const root = scratchRoot();

  const failed = cli(root, "--check");
  assert.equal(failed.status, 1, failed.stderr);
  assert.match(failed.stdout, /missing:/);

  const written = cli(root);
  assert.equal(written.status, 0, written.stderr);

  const passed = cli(root, "--check");
  assert.equal(passed.status, 0, passed.stdout);
});

test("das echte Repo ist synchron: connections und stops bytegleich", () => {
  const result = syncContractFixtures({ root: ROOT, check: true });
  assert.deepEqual(result.problems, []);

  for (const name of ["connections.ok.json", "stops.ok.json"]) {
    const canonical = readFileSync(path.join(ROOT, "contracts/fixtures", name));
    const testCopy = readFileSync(path.join(ROOT, TEST_RESOURCES_DIR, name));
    const rawCopy = readFileSync(path.join(ROOT, RAW_DIR, rawName(name)));
    assert.deepEqual(testCopy, canonical, `${name} weicht in den Testressourcen ab`);
    assert.deepEqual(rawCopy, canonical, `${name} weicht in res/raw ab`);
  }
});

test("das echte Repo hat keine unerwarteten Vertragsdateien", () => {
  const fixtures = readdirSync(path.join(ROOT, "contracts/fixtures")).filter((name) => name.endsWith(".json"));
  const raw = readdirSync(path.join(ROOT, RAW_DIR)).filter((name) => name.endsWith(".json"));
  assert.deepEqual(
    raw.sort(),
    fixtures.map(rawName).sort(),
    "res/raw enthaelt eine andere Menge an Vertragsdateien als contracts/fixtures",
  );
  const resources = readdirSync(path.join(ROOT, TEST_RESOURCES_DIR)).filter((name) => name.endsWith(".json"));
  assert.deepEqual(resources.sort(), fixtures.sort());
});
