import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/postcss";

/*
  Eigene Vite-Instanz für das Design-Sheet.

  Warum nicht die App starten: das Blatt braucht keine Route, keinen Server und
  keine EFA-Daten. Es braucht genau drei Dinge — die echten Komponenten, das
  echte Tailwind und die echten Schriften.

  `css.postcss` steht hier EXPLIZIT: die Wurzel dieses Builds ist dieser Ordner,
  Vite würde `postcss.config.mjs` aus dem Repo also nicht von selbst finden.
*/
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");

/** Stand, den das PDF beschreibt — nicht das Datum des Lesens. */
function commit() {
  try {
    return execSync("git rev-parse --short HEAD", { cwd: repo }).toString().trim();
  } catch {
    return "dev";
  }
}

export default defineConfig({
  root: here,
  define: {
    __SHEET_COMMIT__: JSON.stringify(commit()),
    __SHEET_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  // Schriften und Screens (public/) kommen unverändert aus dem Repo.
  publicDir: path.join(repo, "public"),
  plugins: [react()],
  resolve: {
    alias: { "@": path.join(repo, "src") },
  },
  css: {
    postcss: { plugins: [tailwindcss()] },
  },
  server: {
    port: 5273,
    fs: { allow: [repo] },
  },
  build: {
    outDir: path.join(here, "dist"),
    emptyOutDir: true,
  },
});
