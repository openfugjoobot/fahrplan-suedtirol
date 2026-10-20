import { test } from "@playwright/test";

test("connector geoms", async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto("/");
  const from = page.getByRole("combobox", { name: "Start" });
  const to = page.getByRole("combobox", { name: "Ziel" });
  await from.fill("Neumarkt Fleimstalerstraße 68");
  await page.getByRole("option", { name: /68\/4/ }).first().click();
  await to.fill("Bozen Busbahnhof");
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: /Verbindungen suchen/ }).click();
  await page.getByTestId("connection-row").first().waitFor();
  await page.getByTestId("connection-row").first().click();
  await page.getByRole("dialog", { name: "Verbindungsdetails" }).waitFor();
  await page.waitForTimeout(600);
  const geom = await page.evaluate(() => {
    const rail = document.querySelector("[aria-label=\x27Verbindungsdetails\x27]")!;
    const scroller = rail.querySelector("div.overflow-y-auto")!;
    return [...scroller.children].map((c) => {
      const g = c.getBoundingClientRect();
      const spans = [...c.querySelectorAll("span")].filter((s) => (s as HTMLElement).style.background.includes("repeating") || (s as HTMLElement).className.includes("bg-[var(--line)]") || (s as HTMLElement).className.includes("bg-[var(--ink)") );
      const node = c.querySelector("span.rounded-full.border-2") as HTMLElement | null;
      const line = c.querySelector("span[style*=linear-gradient], span[style*=ink]") as HTMLElement | null;
      return { top: Math.round(g.top), h: Math.round(g.height), nodeRow: node ? [Math.round(node.getBoundingClientRect().top), Math.round(node.getBoundingClientRect().height)] : null, lineRow: line ? [Math.round(line.getBoundingClientRect().top), Math.round(line.getBoundingClientRect().height)] : null, spanCount: spans.length };
    });
  });
  console.log("GEOM", JSON.stringify(geom));
});
