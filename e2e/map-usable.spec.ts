import { test, expect, type Page } from "@playwright/test";

/**
 * Bei offenem Verbindungsdetail muss die Karte daneben bedienbar bleiben.
 * Vorher deckte die Detail-Maske mit `data-map-overlay` den ganzen Viewport
 * klickfangend ab — die Karte liess sich weder ziehen noch antippen.
 */

declare global {
  interface Window {
    __mapCenter?: () => { lat: number; lng: number } | null;
  }
}

async function verbindungOeffnen(page: Page) {
  await page.goto("/de", { waitUntil: "networkidle" });
  await page.waitForTimeout(3500);
  await page.getByRole("combobox", { name: "Start" }).fill("Bozen");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.getByRole("combobox", { name: "Ziel" }).fill("Meran");
  await page.waitForTimeout(1500);
  await page.getByRole("option").first().click();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 30_000 });
  await page.locator("[data-sheet-row]").first().click();
  // Zwei Elemente tragen den Namen (Maske und Blatt) — das Blatt ist gemeint.
  await expect(page.getByRole("dialog", { name: "Verbindungsdetails" }).last()).toBeVisible({ timeout: 20_000 });
}

/** Freie Kartenfläche suchen: nicht im Sheet, nicht in der Suchmaske, nicht im Popup. */
async function freieKarte(page: Page): Promise<{ x: number; y: number } | null> {
  return page.evaluate(() => {
    /*
      Kandidaten oberhalb des hoechsten Sheets und unterhalb der Suchmaske:
      dort liegt garantiert Karte. Die Punkte werden gegen die echten Boxen
      geprueft, nicht gegen feste Anteile der Fensterhoehe.
    */
    const maske = document.querySelector("form[data-search-form]")?.getBoundingClientRect();
    const sheets = [...document.querySelectorAll("[data-testid='drag-sheet']")]
      .map((el) => el.getBoundingClientRect());
    const oben = (maske?.bottom ?? 0) + 20;
    const unten = sheets.length ? Math.min(...sheets.map((r) => r.top)) - 20 : window.innerHeight - 20;
    const mitte = (oben + unten) / 2;
    const punkte = [
      [window.innerWidth - 40, mitte],
      [window.innerWidth - 70, oben + 30],
      [window.innerWidth - 30, unten - 30],
      [window.innerWidth / 2, oben + 20],
    ];
    const befunde: string[] = [];
    for (const [x, y] of punkte) {
      const el = document.elementFromPoint(x, y) as Element | null;
      befunde.push(`${Math.round(x)},${Math.round(y)} -> ${el?.tagName}.${String((el as HTMLElement)?.className).slice(0, 30)}`);
      if (
        el?.closest(".leaflet-container")
        && !el.closest("[data-testid='drag-sheet']")
        && !el.closest("[data-search-form]")
        // Die Maske liegt als Vollflaeche ueber der Karte und faengt Klicks ab.
        && !el.closest("[data-testid='overlay-scrim']")
      ) {
        return { x, y };
      }
    }
    (window as unknown as { __befunde?: string[] }).__befunde = befunde;
    return null;
  });
}

test("Karte bleibt bei offenem Detail bedienbar", async ({ page, isMobile }) => {
  await verbindungOeffnen(page);

  /*
    Mobil deckt das Detail bei `full` die ganze Flaeche — dort gibt es (richtig)
    keine freie Karte. Der interessante Zustand ist `peek`, in dem man die
    Karte sieht und bedienen will. Auf `peek` ziehen.
  */
  if (isMobile) {
    await page.locator("[data-testid='drag-handle']").last().click();
    await page.waitForTimeout(1200);
    console.log("NACH-PEEK " + JSON.stringify(await page.evaluate(() => {
      const sheets = [...document.querySelectorAll("[data-testid='drag-sheet']")];
      return sheets.map((el) => ({
        snap: el.getAttribute("data-snap"),
        box: (() => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; })(),
      }));
    })) + " vh=" + await page.evaluate(() => window.innerHeight));
  }

  const punkt = await freieKarte(page);
  if (!punkt) console.log("BEFUNDE " + JSON.stringify(await page.evaluate(() => (window as unknown as { __befunde?: string[] }).__befunde ?? [])));
  expect(punkt, "keine freie Kartenfläche gefunden").not.toBeNull();

  // Vorher: Was liegt an dieser Stelle? Muss die Karte sein, nicht die Maske.
  const treffer = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y) as Element | null;
    return {
      tag: el?.tagName ?? null,
      imKarte: Boolean(el?.closest(".leaflet-container")),
      imSheet: Boolean(el?.closest("[data-testid='drag-sheet']")),
    };
  }, punkt!);
  console.log("TREFFER " + JSON.stringify(treffer));
  expect(treffer.imKarte, "Klickfläche über der Karte gehört nicht der Karte").toBe(true);

  // Ziehen: die Karte muss sich bewegen.
  await page.mouse.move(punkt!.x, punkt!.y);
  await page.mouse.down();
  await page.mouse.move(punkt!.x - 60, punkt!.y - 40, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(1200);

  /*
    Ein Tipp auf die Karte setzt bewusst einen neuen Startpunkt und verwirft
    damit die offene Verbindung (`searchNearbyAt`). Genau das beweist hier,
    dass der Klick ANKOMMT: die neue Umkreissuche laedt Abfahrten, und das
    alte Detail ist weg.
  */
  await page.evaluate(() => {
    const w = window as unknown as { __req?: string[] };
    w.__req = [];
    const orig = window.fetch;
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/api/")) w.__req?.push(url.split("/api/")[1].split("?")[0]);
      return orig(input, init);
    };
  });
  await page.mouse.click(punkt!.x, punkt!.y);
  await page.waitForTimeout(3000);

  const req = await page.evaluate(() => (window as unknown as { __req?: string[] }).__req ?? []);
  console.log("NACH-KLICK " + JSON.stringify(req));
  // Die Abfrage fuer den neuen Punkt muss gelaufen sein — das kann nur
  // passieren, wenn der Klick die Karte erreicht hat.
  expect(req.some((r) => r === "departures" || r.startsWith("stops")), `Anfragen: ${req.join(", ")}`).toBe(true);
});
