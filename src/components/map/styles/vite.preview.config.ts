import { defineConfig } from "vite";
import path from "node:path";
import { existsSync } from "node:fs";

/*
  Pfad NICHT aus `__dirname` oder `import.meta.url`: diese Datei wird als
  CommonJS geladen (Vite warnt dafuer), und `__dirname` zeigte dabei auf
  `…/styles/preview` — ein Verzeichnis ZU TIEF. `../../..` landete auf
  `src`. Deshalb: vom Projektverzeichnis (cwd) aufwaerts suchen bis
  package.json.
*/
function repoRoot(start: string): string {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, "package.json"))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error("Projektverzeichnis (package.json) nicht gefunden");
}
const ROOT = repoRoot(process.cwd());

/**
 * Vite-Dev-Server fuer die Kartenstil-Vorschau.
 * Ersetzt den handgeschriebenen Node-Server in /tmp: der hatte drei Probleme,
 * die jedes Mal Zeit gekostet haben — veraltete Bundles im Prozess, ein
 * selbstgebauter Glue-String aus zwei esbuild-Ausgaben, und kein HMR.
 * Hier loest Vite genau das: Module werden bei Aenderung neu ausgeliefert,
 * der Browser aktualisiert sich, und `protomaps-themes-base` wird wie jedes
 * andere Paket eingebunden statt per Textkonkatenation.
 * Start: npx vite --config src/components/map/styles/vite.preview.config.ts
 * Key: aus .env.local ueber VITE_-Praefix (siehe preview/main.ts)
 */
export default defineConfig({
  root: path.resolve(ROOT, "src/components/map/styles/preview"),
  /*
    Der `@/`-Alias steht in der tsconfig (Next.js). Vite liest die nicht — ohne
    resolve.alias scheitert jeder Import wie `@/components/ui/mot` mit
    "Failed to resolve import".
  */
  resolve: {
    alias: { "@": path.resolve(ROOT, "src") },
  },
  /*
    Das Projekt nutzt Tailwind 4 als PostCSS-Plugin — Vite kann diese
    Konfiguration nicht laden ("Invalid PostCSS Plugin"). Die Vorschau braucht
    kein Tailwind, deshalb hier ein leerer PostCSS-Stand, statt die
    Projekt-Konfiguration anzufassen.
  */
  css: { postcss: {} },
  server: {
    host: "0.0.0.0",
    port: 8899,
    strictPort: true,
    // Der cloudflared-Container muss durchkommen (UFW-Regel fuer 172.18.0.0/16).
    allowedHosts: ["styles.fugjoo.com", "localhost", "127.0.0.1"],
    /*
      HMR ueber die oeffentliche Domain: der Browser laedt die Seite auf 443,
      der Dev-Server haengt am Vite-Port hinter dem Reverse Proxy. Ohne
      `clientPort` versucht der Client ws://host:<vite-port> und scheitert.

      `protocol: "wss"` MUSS sein: die Seite laeuft ueber HTTPS, ein `ws://`
      wird vom Browser als Mixed Content blockiert (SecurityError, kein
      Handshake). Cloudflare terminiert TLS und reicht unverschluesselt weiter.
    */
    hmr: { clientPort: 443, protocol: "wss" },
  },
  build: {
    target: "es2022",
    outDir: path.resolve(ROOT, "src/components/map/styles/preview/dist"),
    emptyOutDir: true,
  },
});
