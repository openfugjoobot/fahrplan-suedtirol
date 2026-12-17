#!/usr/bin/env node
/**
 * Dev-Server fuer die E2E-Laeufe.
 *
 * Warum ein eigenes Skript: Abgebrochene Laeufe liessen `next dev -p 3200`
 * als Zombie stehen. Der Port war belegt, der alte Prozess antwortete aber
 * nicht mehr — Playwright hat ihn per `reuseExistingServer` uebernommen und
 * jeder Test lief in einen Timeout (gemessen 17.12.).
 *
 * Hier wird der Port zuerst freigeraeumt, dann startet der Server.
 */
import { execSync, spawn } from "node:child_process";

const PORT = process.env.E2E_PORT ?? "3200";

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

const child = spawn("npx", ["next", "dev", "-p", PORT], { stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill("SIGTERM"));
}
