import { test, expect } from "@playwright/test";

/**
 * Steige einer Haltestelle: ein Klick auf einen Haltestellenpunkt holt die
 * Stop-Struktur und zeichnet die Steige (Kugel + punktierte Linie zur
 * Haltestelle). Die Erwartungen bleiben absichtlich grob — welche Steige eine
 * Haltestelle hat, entscheidet EFA, nicht der Test.
 */
test("Klick auf eine Haltestelle zeigt deren Steige", async ({ page }, testInfo) => {
  await page.goto("/");

  const dots = page.locator(".stop-dot");
  await expect(dots.first()).toBeVisible({ timeout: 25_000 });

  // Einen Marker anklicken, der wirklich frei liegt (wie in map-stops.spec.ts).
  const target = await page.evaluate((mobile: boolean) => {
    const boxes = [...document.querySelectorAll<HTMLElement>(".stop-dot")].map((el) => el.getBoundingClientRect());
    const hit = boxes.find((r) =>
      mobile
        ? r.x > 20 && r.x < window.innerWidth - 20 && r.y > window.innerHeight * 0.55 && r.y < window.innerHeight - 60
        : r.x > 400 && r.x < 1300 && r.y > 120 && r.y < 800,
    );
    return hit ? { x: hit.x + hit.width / 2, y: hit.y + hit.height / 2 } : null;
  }, testInfo.project.name === "mobile");
  expect(target).not.toBeNull();

  const struktur = page.waitForResponse((r) => /\/api\/stops\/\d+\/platforms$/.test(r.url()));
  await page.mouse.click(target!.x, target!.y);

  expect((await struktur).status()).toBe(200);
  await expect(page.locator(".leaflet-popup")).toBeVisible();

  // Steig-Ebene liegt über den Haltestellen (600), unter Popover (700).
  const zIndex = await page.evaluate(
    () => getComputedStyle(document.querySelector('.leaflet-pane[class*="platform"]')!).zIndex,
  );
  expect(Number(zIndex)).toBeGreaterThan(600);
  expect(Number(zIndex)).toBeLessThan(700);
});

test("Abfahrten einer Haltestelle zeigt deren Steige", async ({ page }) => {
  // Abfahrts-Link: genau eine Haltestelle, kein Popover — die Steige kommen
  // hier allein aus dem Abfahrtsmodus.
  await page.goto("/?stop=66000468&name=Bahnhof%20Bozen&place=Bozen&coord=11.358386%2C46.496637");

  const pins = page.locator(".platform-pin");
  await expect(pins.first()).toBeVisible({ timeout: 25_000 });
  expect(await pins.count()).toBeGreaterThan(5);

  // Jede Linie ist dünn punktiert und startet an der Haltestelle: alle
  // Anfangspunkte liegen auf demselben Pixel.
  const geo = await page.evaluate(() => {
    const pane = document.querySelector('.leaflet-pane[class*="platform"]')!;
    const starts = [...pane.querySelectorAll("path")].map((p) => {
      const nums = (p.getAttribute("d") ?? "").match(/-?\d+(\.\d+)?/g)!.map(Number);
      return [nums[0], nums[1]];
    });
    const muster = [...new Set([...pane.querySelectorAll("path")].map((p) => p.getAttribute("stroke-dasharray")))];
    return {
      linien: starts.length,
      streuungX: Math.max(...starts.map((s) => s[0])) - Math.min(...starts.map((s) => s[0])),
      streuungY: Math.max(...starts.map((s) => s[1])) - Math.min(...starts.map((s) => s[1])),
      muster,
    };
  });

  expect(geo.linien).toBeGreaterThan(5);
  expect(geo.muster).toEqual(["1 6"]);
  expect(geo.streuungX).toBeLessThanOrEqual(1);
  expect(geo.streuungY).toBeLessThanOrEqual(1);
});
