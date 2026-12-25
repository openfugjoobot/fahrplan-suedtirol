#!/usr/bin/env node
/**
 * Prüft das Design-Sheet ohne PDF: Katalog, Exporte, Screenshots, Seiten-IDs
 * und ein echter Vite-Build.
 *
 * Aufruf: npm run design:check
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { verify } from "./verify.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { errors, pageCount } = verify();

if (errors.length) {
  console.error(`Design-Sheet: ${errors.length} Fehler`);
  for (const error of errors) console.error(`  - ${error}`);
}
if (errors.length) process.exit(1);

await build({ configFile: path.join(here, "vite.config.mjs"), logLevel: "warn" });
console.log(`Design-Sheet: ${pageCount} Seiten, Katalog und Build in Ordnung.`);
