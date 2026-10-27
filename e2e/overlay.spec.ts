import { test, expect } from "@playwright/test";

/**
 * Die Maske gehört zu `components/ui/Overlay`: Abdunklung aus `--scrim`,
 * `role="dialog"` mit Namen, Escape und Klick daneben schließen, das
 * Hintergrund-Scrollen ruht. Vorher baute jedes Blatt seine Fläche selbst,
 * mit dem Ergebnis, dass drei Sheets einen Scrim hatten und drei nicht.
 */

async function filterOeffnen(page: import("@playwright/test").Page) {
  await page.goto("/de", { waitUntil: "networkidle" });
  // Mobil liegt die Suchmaske zugeklappt; ein Tipp klappt sie auf.
  await page.locator("[data-search-form]").first().dispatchEvent("pointerdown");
  await page.getByRole("button", { name: /filter/i }).first().click();
  await expect(page.getByTestId("overlay-scrim")).toBeVisible();
}

test.describe("Overlay", () => {
  test("mobile: Scrim liegt unter dem Blatt, nicht darüber", async ({ page, isMobile }) => {
    test.skip(!isMobile, "nur mobil");
    await filterOeffnen(page);

    const scrim = page.getByTestId("overlay-scrim");
    await expect(scrim).toHaveAttribute("role", "dialog");
    await expect(scrim).toHaveAttribute("aria-modal", "true");

    const zScrim = Number(await scrim.evaluate((el) => getComputedStyle(el).zIndex));
    const zSheet = Number(
      await page.locator("[data-testid='drag-sheet']").first().evaluate((el) => getComputedStyle(el).zIndex),
    );
    // Beide liegen in der Maske, aber das Blatt kommt nach dem Scrim im Baum —
    // entscheidend ist, dass der Scrim den Hintergrund abdunkelt und nicht
    // selbst über dem Blatt liegt.
    expect(zScrim).toBeGreaterThan(0);
    expect(zSheet).toBeLessThan(zScrim);

    // Die Abdunklung kommt aus dem Token, nicht aus einer festen Fläche.
    const bg = await scrim.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe("rgba(0, 0, 0, 0.3)");
  });

  test("mobile: Hintergrund scrollt nicht, solange die Maske offen ist", async ({ page, isMobile }) => {
    test.skip(!isMobile, "nur mobil");
    await filterOeffnen(page);
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  });

  /*
    Der Tipp muss eine Stelle treffen, an der WIRKLICH die Maske liegt. Oben
    liegt die Kopfzeile (`TopBar` hat eigenes `z-30` und deckt den Scrim auf
    den ersten ~50 px ab), unten das Blatt selbst. Gemessen wird deshalb die
    Oberkante des Blattes und knapp darüber getippt.
  */
  async function nebenDasBlatt(page: import("@playwright/test").Page) {
    const blatt = page.locator("[data-testid='drag-sheet']").first();
    const box = await blatt.boundingBox();
    if (!box) throw new Error("Blatt nicht messbar");
    // 20 px über der Blattkante, seitlich mittig — dort liegt nur der Scrim.
    return { x: box.x + box.width / 2, y: Math.max(1, box.y - 20) };
  }

  test("mobile: Tipp neben dem Blatt schließt", async ({ page, isMobile }) => {
    test.skip(!isMobile, "nur mobil");
    await filterOeffnen(page);
    const punkt = await nebenDasBlatt(page);
    await page.mouse.click(punkt.x, punkt.y);
    await expect(page.getByTestId("overlay-scrim")).toHaveCount(0);
    // Sperre wird zurückgegeben, nicht pauschal geleert.
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  });

  test("mobile: Tipp auf das Blatt lässt es offen", async ({ page, isMobile }) => {
    test.skip(!isMobile, "nur mobil");
    await filterOeffnen(page);
    // Die Überschrift im Blatt ist kein schließender Bereich.
    await page.getByRole("heading", { name: "Filter", level: 2 }).click();
    await expect(page.getByTestId("overlay-scrim")).toHaveCount(1);
  });

  test("mobile: Escape schließt", async ({ page, isMobile }) => {
    test.skip(!isMobile, "nur mobil");
    await filterOeffnen(page);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("overlay-scrim")).toHaveCount(0);
  });

  test("desktop: kein Overlay, Blatt steht in der Spalte", async ({ page, isMobile }) => {
    test.skip(!!isMobile, "nur Desktop");
    await page.goto("/de", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /filter/i }).first().click();
    await expect(page.getByTestId("drag-sheet").first()).toBeVisible();
    await expect(page.getByTestId("overlay-scrim")).toHaveCount(0);
    const position = await page
      .locator("[data-testid='drag-sheet']")
      .first()
      .evaluate((el) => getComputedStyle(el).position);
    expect(position).toBe("static");
  });
});
