import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  /*
    EFA-Antworten im Dev/CI sind kalt teils >15 s. 60 s reichten fuer Suche,
    axe-Audit und Klick zusammen nicht; 120 s lassen den Ablauf zu, ohne einen
    echten Haenger zu verstecken.
  */
  timeout: 120_000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3200",
    /*
      Sprache festnageln: die Specs gehen auf "/" ohne Praefix, und die
      Middleware leitet dann nach `accept-language` um. Ohne diese Zeile
      landete der Lauf je nach Umgebung auf /en, und jeder Selektor mit
      deutschem Text ("Start", "Meldungen") lief in einen Timeout.
    */
    locale: "de-DE",
    // reuse the browser already present on this host
    launchOptions: {
      ...(process.env.PLAYWRIGHT_CHROMIUM_PATH
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
        : {}),
      // this host runs without unprivileged user namespaces
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    },
  },
  /*
    Der Dev-Server gehoert zum Lauf: vorher musste ihn jemand von Hand auf
    3200 starten, sonst scheiterte jeder Test mit ERR_CONNECTION_REFUSED.
    `reuseExistingServer` laesst einen bereits laufenden Server stehen.
  */
  webServer: {
    /*
      Eigenes Skript statt `next dev`: es raeumt einen haengenden Dev-Server
      auf dem Port weg. Mit `reuseExistingServer: true` uebernahm Playwright
      sonst einen Zombie aus einem abgebrochenen Lauf, und jeder Test lief in
      den Timeout (gemessen 17.12.).

      Das Skript baut jetzt zuerst und startet dann `next start`; der Timeout
      deckt den Build mit ab (gemessen ~90 s, mit Reserve).
    */
    command: "node scripts/e2e-server.mjs",
    url: "http://127.0.0.1:3200/de",
    reuseExistingServer: process.env.E2E_REUSE === "1",
    timeout: 300_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    },
  ],
});
