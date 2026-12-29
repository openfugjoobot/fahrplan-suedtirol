#!/usr/bin/env node
/**
 * Erzeugt `docs/design/android-component-map.md` ausschließlich aus
 * `docs/design/android-component-map.json`.
 *
 * Warum generiert: Die Matrix ist eine Prüfliste, kein Fließtext. Wenn Tabelle
 * und JSON auseinanderlaufen, prüft der Wächter die falsche Sache. Der
 * Renderer ist deshalb die einzige Stelle, die Markdown schreibt.
 *
 * Aufruf: npm run render:android-map
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Reihenfolge der Abschnitte — dieselbe Gliederung wie im Design-Spec. */
export const GROUP_ORDER = [
  "Grundlagen",
  "Shell",
  "Suche",
  "Sheets",
  "Ergebnisse",
  "Abfahrten",
  "Details",
  "Meldungen",
  "Einstellungen",
  "Fahrtenbuch",
  "Begleiter",
  "Karte",
  "PWA/Plattform",
];

export const MAP_JSON = "docs/design/android-component-map.json";
export const MAP_MD = "docs/design/android-component-map.md";

const COLUMNS = [
  "Datei",
  "Modul",
  "Aufgabe und Verwendung",
  "Zustände",
  "Compose / nativ",
  "Individueller Anteil",
  "Kategorie",
  "Web",
  "Phase",
  "Verhalten",
  "Responsive und Textgrenzen",
  "Accessibility",
  "Testnachweis",
];

/** Rohrzeichen und Zeilenumbrüche würden die Tabelle zerlegen. */
export function cell(value) {
  const text = Array.isArray(value) ? value.join("<br>") : String(value ?? "");
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\|/g, "\\|")
    .replace(/\n+/g, "<br>")
    .trim();
}

function table(entries) {
  const head = `| ${COLUMNS.join(" | ")} |`;
  const rule = `|${COLUMNS.map(() => "---").join("|")}|`;
  const rows = entries.map((entry) => {
    const values = [
      `\`${entry.file}\``,
      entry.module,
      `${entry.task} ${entry.usage}`,
      entry.states,
      entry.compose,
      entry.custom,
      entry.category,
      entry.webDecision,
      entry.phase,
      entry.behavior,
      entry.responsive,
      entry.accessibility,
      entry.tests,
    ];
    return `| ${values.map(cell).join(" | ")} |`;
  });
  return [head, rule, ...rows].join("\n");
}

/**
 * Rendert das vollständige Dokument. Deterministisch: keine Uhr, kein
 * Dateisystem, keine Sortierung nach Zufall — nur `stand` und `components`.
 */
export function renderAndroidComponentMap(map) {
  const components = map.components ?? [];
  const groups = new Map(GROUP_ORDER.map((group) => [group, []]));
  for (const entry of components) {
    const liste = groups.get(entry.group);
    if (!liste) continue;
    liste.push(entry);
  }

  const offen = components.filter(
    (entry) => entry.category === "not-applicable",
  ).length;
  const native = components.length - offen;

  const lines = [
    "# Android-Komponentenmatrix",
    "",
    `Stand: ${map.stand}. Generiert aus \`${MAP_JSON}\` — nicht von Hand`,
    "bearbeiten. Neu erzeugen mit `npm run render:android-map`, prüfen mit",
    "`npm run check:android-map`.",
    "",
    `${components.length} Produktionsdateien unter \`src/components/**/*.tsx\``,
    `(ohne \`__tests__\`), davon ${native} mit nativem Gegenstück und ${offen} als`,
    "`not-applicable` (Landing und PWA). Jede Zeile nennt Aufgabe, Zustände,",
    "Compose-Gegenstück, individuellen Anteil, Verhalten, Textgrenzen,",
    "Accessibility und den Testnachweis.",
    "",
    "## Abdeckung",
    "",
    "| Gruppe | Dateien | mit Gegenstück | not-applicable |",
    "|---|---|---|---|",
  ];

  for (const group of GROUP_ORDER) {
    const entries = groups.get(group) ?? [];
    if (!entries.length) continue;
    const ohne = entries.filter(
      (entry) => entry.category === "not-applicable",
    ).length;
    lines.push(
      `| ${group} | ${entries.length} | ${entries.length - ohne} | ${ohne} |`,
    );
  }
  lines.push(
    `| **Gesamt** | **${components.length}** | **${native}** | **${offen}** |`,
  );

  for (const group of GROUP_ORDER) {
    const entries = groups.get(group) ?? [];
    if (!entries.length) continue;
    lines.push("", `## ${group}`, "", table(entries));
  }

  return `${lines.join("\n")}\n`;
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const map = JSON.parse(readFileSync(join(root, MAP_JSON), "utf8"));
  const markdown = renderAndroidComponentMap(map);
  writeFileSync(join(root, MAP_MD), markdown);
  const count = (map.components ?? []).length;
  console.log(`Android-Komponentenmatrix: ${count} Dateien nach ${MAP_MD} geschrieben.`);
}
