import { test, expect } from "@playwright/test";

test("Karte zeigt Haltestellen in Bozen, Labels und wählt per Klick", async ({ page }, testInfo) => {
  await page.goto("/");

  const dots = page.locator(".stop-dot");
  await expect(dots.first()).toBeVisible({ timeout: 25_000 });
  expect(await dots.count()).toBeGreaterThan(5);

  // Ab Zoom 14 tragen die Haltestellen sichtbare Namen.
  await expect(page.locator(".leaflet-tooltip").first()).toBeVisible();

  // Einen Marker anklicken, der wirklich im Sichtfeld liegt.
  const target = await page.evaluate((mobile: boolean) => {
    const dots = [...document.querySelectorAll<HTMLElement>(".stop-dot")];
    // Mobil: Suchkarte oben, "In der Nähe"-Fläche darunter — freier Bereich unten.
    const hit = dots
      .map((el) => el.getBoundingClientRect())
      .find((r) =>
        mobile
          ? r.x > 20 && r.x < window.innerWidth - 20 && r.y > window.innerHeight * 0.55 && r.y < window.innerHeight - 60
          : r.x > 400 && r.x < 1300 && r.y > 120 && r.y < 800,
      );
    return hit ? { x: hit.x + hit.width / 2, y: hit.y + hit.height / 2 } : null;
  }, testInfo.project.name === "mobile");
  expect(target).not.toBeNull();

  await page.mouse.click(target!.x, target!.y);
  await expect(page.getByRole("button", { name: "Als Start" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Als Ziel" })).toBeVisible();
});
