import { test, expect } from "@playwright/test";

/**
 * Das Haltestellen-Popover gehört zur Haltestelle: ein Tipp auf einen
 * beliebigen anderen Kartenpunkt schließt es. Vorher blieb es auf dem
 * Touchscreen stehen, weil Leaflets eigenes `preclick`-Schließen den
 * Klick-Handler nicht zuverlässig erreichte.
 */
test("Tipp auf die Karte schließt das Haltestellen-Popup", async ({ page, isMobile }) => {
  await page.goto("/de", { waitUntil: "networkidle" });
  await page.waitForTimeout(4000);
  await page.locator(".stop-dot").first().waitFor({ timeout: 25_000 });

  /*
    Nur einen wirklich FREI liegenden Punkt wählen: der erste Marker kann
    unter Suchkarte, Sheet oder einem Cluster liegen — dann trifft der Klick
    die Karte nicht, und das Popup bleibt (richtig) aus. Vorher lief der Test
    deshalb am Desktop in einen Timeout.
  */
  const ziel = await page.evaluate((mobil: boolean) => {
    const el = [...document.querySelectorAll<HTMLElement>(".stop-dot")].map((e) => e.getBoundingClientRect())
      .filter((b) => (mobil
        ? b.x > 20 && b.x < window.innerWidth - 20 && b.y > window.innerHeight * 0.5 && b.y < window.innerHeight - 80
        : b.x > 480 && b.x < 1200 && b.y > 150 && b.y < 750))
      .find((b) => {
        const x = b.x + b.width / 2;
        const y = b.y + b.height / 2;
        const el = document.elementFromPoint(x, y) as Element | null;
        return Boolean(el?.closest(".stop-dot"));
      });
    return el ? { x: el.x + el.width / 2, y: el.y + el.height / 2 } : null;
  }, isMobile);
  expect(ziel).not.toBeNull();

  await page.mouse.click(ziel!.x, ziel!.y);
  // Das Popup öffnet erst, wenn die Karte steht.
  await expect(page.locator(".maplibregl-popup")).toBeVisible({ timeout: 10_000 });

  // Freie Kartenfläche suchen: nicht im Popup, nicht im Sheet, nicht in der Suche.
  const leer = await page.evaluate((mobil: boolean) => {
    const p = document.querySelector(".maplibregl-popup")?.getBoundingClientRect();
    const punkte = mobil
      ? [[20, 180], [370, 180], [20, 420], [370, 620]]
      : [[1250, 100], [1250, 800], [640, 120], [1150, 720]];
    for (const [x, y] of punkte) {
      const el = document.elementFromPoint(x, y) as Element | null;
      const frei = el?.closest(".leaflet-container")
        && !el.closest(".maplibregl-popup")
        && !el.closest("[data-testid='drag-sheet']")
        && !el.closest("[data-search-form]");
      if (frei && (!p || y < p.top - 30 || y > p.bottom + 30)) return { x, y };
    }
    return null;
  }, isMobile);
  expect(leer).not.toBeNull();

  await page.mouse.click(leer!.x, leer!.y);
  await expect(page.locator(".maplibregl-popup")).toHaveCount(0, { timeout: 5000 });
});
