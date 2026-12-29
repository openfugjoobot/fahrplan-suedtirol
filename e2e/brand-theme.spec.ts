import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Die Marke im Dunkelmodus — ohne Blitz.
 *
 * Vorher waehlte ein React-Effekt das Zeichen (`darkNow`). Der Server kennt
 * die Darstellung nicht (sie liegt in `localStorage`) und lieferte deshalb
 * immer die blaue Kachel; im Dunkelmodus blitzte sie beim Neuladen auf, bis
 * die Hydration tauschte (gemeldet 21.12.).
 *
 * Jetzt stehen beide Zeichen im HTML und `[data-theme]` am <html> entscheidet.
 * Genau das pruefen die Tests: die Wahl muss schon VOR der Hydration stimmen.
 */

/** Darf die Hydration verhindern — der erste Frame bleibt dadurch stehen. */
async function ohneHydration(page: Page, theme: "dark" | "light") {
  /*
    Nur Skripte blocken, nicht den ganzen Pfad.

    Seit Next 16 liegt das Stylesheet unter `/_next/static/chunks/…css`. Der
    frueher pauschale Filter auf diesen Pfad riss deshalb auch die Gestaltung
    heraus: ohne CSS standen beide Zeichen da (`display: inline`), und der Test
    meldete einen Fehler, den die App nicht hatte.
  */
  await page.route("**/_next/static/**", (route) =>
    route.request().resourceType() === "script" ? route.abort() : route.continue(),
  );
  await page.addInitScript((wahl) => {
    window.localStorage.setItem("fahrplan-theme", wahl);
  }, theme);
}

async function sichtbaresZeichen(page: Page) {
  return page.evaluate(() => {
    const lesen = (id: string) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      return el ? getComputedStyle(el).display : null;
    };
    return {
      theme: document.documentElement.dataset.theme ?? null,
      hell: lesen("brand-icon-light"),
      dunkel: lesen("brand-icon-dark"),
    };
  });
}

test.describe("Marke je Darstellung", () => {
  test("das Server-HTML bringt beide Zeichen mit", async ({ page }) => {
    /*
      Der Kern der Reparatur: das dunkle Zeichen kommt ohne JavaScript aus.
      Fehlt es hier, ist der Blitz zurueck — egal wie die Hydration aussieht.
    */
    const antwort = await page.request.get(APP_PATH);
    const html = await antwort.text();
    expect(html).toContain("icon.svg");
    expect(html).toContain("icon-bright.svg");
  });

  test("Dunkelmodus: die helle Fassung ist schon im ersten Frame sichtbar", async ({ page }) => {
    await ohneHydration(page, "dark");
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });

    const zeichen = await sichtbaresZeichen(page);
    expect(zeichen.theme, "Boot-Skript hat das Theme nicht gesetzt").toBe("dark");
    expect(zeichen.dunkel, "helle Fassung fehlt").not.toBe("none");
    expect(zeichen.hell, "blaue Kachel steht noch daneben").toBe("none");
  });

  test("Hellmodus: die blaue Kachel, ohne helle Fassung", async ({ page }) => {
    await ohneHydration(page, "light");
    await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });

    const zeichen = await sichtbaresZeichen(page);
    expect(zeichen.theme).toBe("light");
    expect(zeichen.hell).not.toBe("none");
    expect(zeichen.dunkel).toBe("none");
  });
});
