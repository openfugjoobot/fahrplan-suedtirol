import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "src") } },
  /*
    CSS NICHT verarbeiten: Komponenten importieren `maplibre-gl.css`, und Vite
    zoege dafuer PostCSS + Tailwind herein. In Tests ist CSS bedeutungslos, und
    der PostCSS-Loader scheitert dort an der Plugin-Form von `postcss.config.mjs`
    („Invalid PostCSS Plugin found at: plugins[0]", gemessen 31.10.). Leere
    Stub statt Fehler.
  */
  css: false,
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["e2e/**", "node_modules/**"],
  },
});
