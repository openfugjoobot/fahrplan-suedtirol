import { test, expect } from "@playwright/test";

/**
 * `/analytics` ist das interne Dashboard: kein Sprachpfad, kein Login, aber
 * `noindex` und nirgends verlinkt. Der Test prüft, dass die Middleware die
 * Adresse nicht nach `/de/analytics` umleitet, dass die Seite rendert und dass
 * der JSON-Export den Zeitraum liefert.
 */

test.describe("/analytics", () => {
  test("rendert ohne Sprachumleitung und ohne Indexierung", async ({ page }) => {
    const response = await page.goto("/analytics", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe("/analytics");

    await expect(page.getByRole("heading", { name: "Nutzung", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "7 Tage" })).toBeVisible();

    const headers = response?.headers() ?? {};
    expect(headers["x-robots-tag"]).toContain("noindex");
    expect(headers["cache-control"]).toContain("no-store");

    // Die Zieh-Geste zum Neuladen ist auf dieser Seite erlaubt (globals.css sperrt sie).
    const overscroll = await page.evaluate(
      () => getComputedStyle(document.documentElement).overscrollBehaviorY,
    );
    expect(overscroll).toBe("auto");
  });

  test("liefert den Bericht als JSON", async ({ request }) => {
    const response = await request.get("/analytics/report?range=7");
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      days: unknown[];
      totals: Record<string, number>;
      routes: unknown[];
    };
    expect(body.days).toHaveLength(7);
    expect(body.totals).toHaveProperty("api");
    expect(Array.isArray(body.routes)).toBe(true);
  });
});
