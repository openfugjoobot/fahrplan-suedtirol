import { defineConfig, loadEnv } from "vite";
import path from "node:path";
import { existsSync } from "node:fs";

/*
  Der Key wird EINMAL beim Laden dieser Datei gelesen, nicht im Config-
  Callback: im Dev-Server war `loadEnv` im Callback noch nicht ausgewertet,
  `define` sah "" — die Karte blieb komplett leer, waehrend `vite build`
  funktionierte. Beim Setzen der Umgebungsvariable fuer den Prozess bleibt
  beides gleich, weil Vite `.env` erst nach dem Laden dieser Datei liest
  und `process.env` Vorrang hat.
*/
/*
  Pfad NICHT aus `__dirname` oder `import.meta.url`: diese Datei wird als
  CommonJS geladen (Vite warnt dafuer), und `__dirname` zeigte dabei auf
  `…/styles/preview` — ein Verzeichnis ZU TIEF. `../../..` landete auf
  `src`, `loadEnv` fand keine `.env.local`, der Key blieb "" und die Karte
  war komplett leer (MapLibre meldet trotzdem "style loaded").
  Deshalb: vom Projektverzeichnis (cwd) aufwaerts suchen bis package.json.
*/
function repoRoot(start: string): string {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, "package.json")) && existsSync(path.join(dir, ".env.local"))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  throw new Error("Projektverzeichnis mit .env.local nicht gefunden");
}
const ROOT = repoRoot(process.cwd());
const env = loadEnv("development", ROOT, "NEXT_PUBLIC_");
const MAP_KEY = env.NEXT_PUBLIC_PROTOMAPS_API_KEY ?? process.env.NEXT_PUBLIC_PROTOMAPS_API_KEY ?? "";
if (MAP_KEY) process.env.VITE_PROTOMAPS_API_KEY = MAP_KEY;

/**
 * Vite-Dev-Server fuer die Kartenstil-Vorschau.
 *
 * Ersetzt den handgeschriebenen Node-Server in /tmp: der hatte drei Probleme,
 * die jedes Mal Zeit gekostet haben — veraltete Bundles im Prozess, ein
 * selbstgebauter Glue-String aus zwei esbuild-Ausgaben, und kein HMR.
 *
 * Hier loest Vite genau das: Module werden bei Aenderung neu ausgeliefert,
 * der Browser aktualisiert sich, und `protomaps-themes-base` wird wie jedes
 * andere Paket eingebunden statt per Textkonkatenation.
 *
 * Start:  npx vite --config src/components/map/styles/vite.preview.config.ts
 * Key:    aus .env.local ueber VITE_-Praefix (siehe preview/main.ts)
 */
export default defineConfig({
  root: path.resolve(ROOT, "src/components/map/styles/preview"),
  /*
    Der Key steht in .env.local als NEXT_PUBLIC_PROTOMAPS_API_KEY. Vite
    exponiert per Default nur VITE_*, deshalb wird der Wert hier explizit
    unter dem Vite-Namen definiert. `build.ts` liest zuerst process.env
    (Next.js), dann import.meta.env (Vorschau) — derselbe Key, ein Name.
  */
  define: {
    "import.meta.env.VITE_PROTOMAPS_API_KEY": JSON.stringify(
      /*
        `NEXT_PUBLIC_PROTOMAPS_API_KEY` steht in .env.local; Vite exponiert per
        Default nur `VITE_*`. Ohne diesen Eintrag bleibt der Key "" und die
        Karte ist komplett leer — MapLibre meldet trotzdem "style loaded",
        weil die 403 pro Kachel nur als Fehler auftaucht.
      */
      MAP_KEY,
    ),
  },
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
  esbuild: { target: "es2022" },
  build: { outDir: path.resolve(ROOT, "src/components/map/styles/preview/dist"), emptyOutDir: true },
});
