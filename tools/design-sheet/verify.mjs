import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");

const catalogPath = path.join(here, "lib/catalog.json");
const pagesPath = path.join(here, "lib/pages.ts");
const shotsDir = path.join(repo, "public/landing/mockups");

function readCatalog() {
  return JSON.parse(readFileSync(catalogPath, "utf8"));
}

function readPageIds() {
  const source = readFileSync(pagesPath, "utf8");
  return [...source.matchAll(/\{\s*id:\s*"([^"]+)"/g)].map((match) => match[1]);
}

function exportsSymbol(file, symbol) {
  const source = readFileSync(file, "utf8");
  const patterns = [
    new RegExp(`export\\s+(?:async\\s+)?function\\s+${symbol}\\b`),
    new RegExp(`export\\s+(?:const|let|class)\\s+${symbol}\\b`),
    new RegExp(`export\\s*\\{[^}]*\\b${symbol}\\b[^}]*\\}`),
  ];
  return patterns.some((pattern) => pattern.test(source));
}

/** Prüft Katalog, Dateien, Exporte, Screenshots und Seiten-IDs. */
export function verify() {
  const errors = [];
  const catalog = readCatalog();
  const pageIds = readPageIds();

  if (pageIds.length === 0) {
    errors.push("pages.ts: keine PAGE_META-Einträge gefunden");
  }
  if (new Set(pageIds).size !== pageIds.length) {
    errors.push("pages.ts: doppelte Seiten-ID");
  }

  for (const module of catalog.modules ?? []) {
    if (!module.id || !module.name || !module.page) {
      errors.push(`catalog.json: Eintrag ohne id/name/page (${JSON.stringify(module)})`);
      continue;
    }
    if (!pageIds.includes(module.page)) {
      errors.push(`catalog.json: ${module.name} verweist auf unbekannte Seite "${module.page}"`);
    }

    if (module.kind === "live") {
      const file = path.join(repo, module.file);
      if (!existsSync(file)) {
        errors.push(`catalog.json: ${module.name}: Datei fehlt (${module.file})`);
      } else if (!exportsSymbol(file, module.export)) {
        errors.push(`catalog.json: ${module.name}: Export "${module.export}" fehlt in ${module.file}`);
      }
    }

    for (const shot of module.shots ?? []) {
      const file = path.join(shotsDir, `${shot}.webp`);
      if (!existsSync(file)) {
        errors.push(`catalog.json: ${module.name}: Screenshot fehlt (${shot}.webp)`);
      }
    }
  }

  return { errors, pageCount: pageIds.length };
}
