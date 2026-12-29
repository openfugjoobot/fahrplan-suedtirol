#!/usr/bin/env node
/**
 * Server fuer die E2E-Laeufe.
 *
 * Warum ein eigenes Skript: Abgebrochene Laeufe liessen `next dev -p 3200`
 * als Zombie stehen. Der Port war belegt, der alte Prozess antwortete aber
 * nicht mehr — Playwright hat ihn per `reuseExistingServer` uebernommen und
 * jeder Test lief in einen Timeout (gemessen 17.12.).
 *
 * Hier wird der Port zuerst freigeraeumt, dann startet der Server.
 *
 * **Seit dem Next-16-Upgrade laeuft der Lauf gegen den Produktionsbuild.**
 * Der Dev-Server bricht waehrend der Tests unter Fast Refresh zusammen:
 * React raeumt Layout-Effekte ab, waehrend ein HMR-Update die Seite neu
 * aufbaut, und wirft `Cannot read properties of null (reading 'removeChild')`
 * sowie `Should not already be working.` — gemessen 29.12. an 154 von 210
 * Tests, waehrend derselbe Klick gegen `next start` fehlerfrei durchlief.
 * Der Dev-Server ist zum Entwickeln da, nicht als Testziel; im Betrieb sieht
 * niemand Fast Refresh. `E2E_MODE=dev` holt ihn fuer die Fehlersuche zurueck.
 */
import { execSync, spawn } from "node:child_process";

const PORT = process.env.E2E_PORT ?? "3200";
const MODE = process.env.E2E_MODE === "dev" ? "dev" : "prod";

try {
  const belegt = execSync(`ss -ltnp 2>/dev/null | grep ':${PORT} ' || true`).toString();
  for (const treffer of belegt.matchAll(/pid=(\d+)/g)) {
    try {
      process.kill(Number(treffer[1]), "SIGKILL");
      console.log(`[e2e-server] alter Prozess ${treffer[1]} auf :${PORT} beendet`);
    } catch {
      /* schon weg */
    }
  }
} catch {
  /* kein ss: dann einfach starten */
}

const child =
  MODE === "dev"
    ? spawn("npx", ["next", "dev", "-p", PORT], { stdio: "inherit" })
    : /*
        Eigener Cache-Pfad beim Bauen (`build:ci`): sonst kollidiert der Build
        mit einem laufenden Container, der seine Datenbank im Volume haelt
        ("database is locked") — dieselbe Falle wie im Dockerfile.
      */
      spawn("sh", ["-c", `npm run build:ci && npx next start -p ${PORT}`], {
        stdio: "inherit",
      });

child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill("SIGTERM"));
}
