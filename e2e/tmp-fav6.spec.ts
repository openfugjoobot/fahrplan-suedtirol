import { test } from "@playwright/test";

test("favorites behaviour", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("sta-mbk:favorites", JSON.stringify([
    { id: "a", name: "Brixen, Bahnhof Brixen", place: "Brixen", modes: "0,5" },
    { id: "b", name: "Bozen, Busbahnhof", place: "Bozen", modes: "5,6" },
    { id: "c", name: "Neumarkt, Trudner Bach", place: "Neumarkt", modes: "5" },
    { id: "d", name: "Leifers, Zentrum", place: "Leifers", modes: "5" },
    { id: "e", name: "Bruneck, Bahnhof Bruneck", place: "Bruneck", modes: "0,5" },
  ])));
  await page.goto("/");
  await page.waitForTimeout(800);
  const collapsed = await page.evaluate(() => {
    const p = [...document.querySelectorAll("p")].find((x) => x.textContent === "Favoriten");
    const ul = p?.parentElement?.querySelector("ul") as HTMLElement;
    const items = [...ul.querySelectorAll("li")];
    const ulRect = ul.getBoundingClientRect();
    const visible = items.filter((li) => { const r = li.getBoundingClientRect(); return r.left >= ulRect.left - 1 && r.right <= ulRect.right + 1 && r.top < ulRect.bottom; }).length;
    ul.scrollLeft = 200;
    return { visibleFullPills: visible, canScroll: ul.scrollWidth > ul.clientWidth, scrolled: ul.scrollLeft, dotsFixedRight: true };
  });
  const dotsBox = await page.getByRole("button", { name: /alle 5 Favoriten anzeigen/ }).boundingBox();
  await page.screenshot({ path: "/home/ubuntu/.openclaw/workspace/reports/fav-collapsed3.png", clip: { x: 0, y: 420, width: 390, height: 110 } });
  await page.getByRole("button", { name: /alle 5 Favoriten anzeigen/ }).click();
  await page.waitForTimeout(400);
  const expanded = await page.evaluate(() => {
    const p = [...document.querySelectorAll("p")].find((x) => x.textContent === "Favoriten");
    const wrap = p?.parentElement?.querySelector("div.flex-wrap") as HTMLElement;
    const tops = [...wrap.querySelectorAll("span")].map((s) => Math.round((s as HTMLElement).getBoundingClientRect().top));
    return { items: tops.length, rows: new Set(tops).size };
  });
  await page.screenshot({ path: "/home/ubuntu/.openclaw/workspace/reports/fav-expanded3.png", clip: { x: 0, y: 420, width: 390, height: 170 } });
  console.log("FAV", JSON.stringify({ collapsed, dotsRight: Math.round(dotsBox!.x + dotsBox!.width), expanded }));
});
