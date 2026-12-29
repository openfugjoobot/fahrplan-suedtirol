import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";
import { APP_PATH, mockStopSuggestions } from "./helpers/app";

/**
 * Der Fehlerfall der Verbindungssuche.
 *
 * Vorher stand die Meldung als frei schwebender roter Kasten (`absolute
 * top-16`) über der Suchkarte und verdeckte die Felder. Das Design-Sheet legt
 * den Fehler in die Liste: Titel, Ursache, „Erneut versuchen“, aufklappbare
 * Details. `ConnectionList` hatte diesen Zweig schon — er war nur nie
 * angeschlossen, weil niemand `error` übergab.
 *
 * Die Fixture ist die echte API-Antwort (`contracts/fixtures/connections.ok.json`),
 * damit der Retry ohne EFA prüfbar ist.
 */
const VERBINDUNGEN = JSON.parse(
  readFileSync(resolve(process.cwd(), "contracts/fixtures/connections.ok.json"), "utf8"),
) as { connections: unknown[] };

test.describe("Suche fehlgeschlagen", () => {
  test("Fehler steht im Ergebnisblatt, die Maske bleibt frei — Retry lädt", async ({ page }) => {
    await mockStopSuggestions(page);

    let anfragen = 0;
    await page.route("**/api/connections?*", async (route) => {
      anfragen += 1;
      if (anfragen === 1) {
        await route.fulfill({
          status: 502,
          json: {
            code: "efa_unavailable",
            message: "Der Fahrplan-Server ist nicht erreichbar.",
          },
        });
        return;
      }
      await route.fulfill({ json: VERBINDUNGEN });
    });

    await page.goto(APP_PATH);
    const boxes = page.locator("input[role=combobox]");
    await boxes.first().click();
    await boxes.first().fill("Bozen");
    await page.waitForSelector("[role=option]");
    await page.getByRole("option").first().click();
    await boxes.nth(1).click();
    await boxes.nth(1).fill("Meran");
    await page.waitForSelector("[role=option]");
    await page.getByRole("option").first().click();

    const sheet = page.locator('section[aria-label="Verbindungen"]').first();
    await expect(sheet).toBeVisible();

    const panel = sheet.getByRole("alert");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Fahrplan gerade nicht erreichbar");
    // Ursache im Klartext, nicht nur „nochmal versuchen“.
    await expect(panel).toContainText("Der Fahrplan-Server hat nicht geantwortet.");
    // Kein Leerzustand: ein Fehler ist keine leere Liste.
    await expect(sheet.getByText("Keine Verbindung gefunden")).toHaveCount(0);

    /*
      Der Befund steht aufklappbar darunter — im Test heißt der Server-Code
      plus Status, wie `HTTP 503` im Design-Sheet.
    */
    await panel.getByText("Technische Details").click();
    await expect(panel.getByText("efa_unavailable · HTTP 502")).toBeVisible();

    // Die Maske trägt den Fehler nicht mehr: kein Kasten über den Feldern.
    await expect(page.getByTestId("search-panel")).not.toContainText("Fahrplan-Server");

    await panel.getByRole("button", { name: "Erneut versuchen" }).click();
    await expect(page.getByTestId("connection-row").first()).toBeVisible();
    await expect(sheet.getByRole("alert")).toHaveCount(0);
    expect(anfragen).toBe(2);
  });
});
