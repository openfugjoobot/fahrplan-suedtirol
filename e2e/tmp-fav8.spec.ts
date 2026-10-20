import { test } from "@playwright/test";

test("three pills", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("sta-mbk:favorites", JSON.stringify([
    { id: "a", name: "Brixen, Bahnhof Brixen", place: "Brixen", modes: "0,5" },
    { id: "b", name: "Bozen, Busbahnhof", place: "Bozen", modes: "5,6" },
    { id: "c", name: "Neumarkt, Trudner Bach", place: "Neumarkt", modes: "5" },
    { id: "d", name: "Leifers, Zentrum", place: "Leifers", modes: "5" },
    { id: "e", name: "Bruneck, Bahnhof Bruneck", place: "Bruneck", modes: "0,5" },
  ])));
  await page.goto("/");
  await page.waitForTimeout(700);
  const block = page.getByText("Favoriten").first().locator("xpath=..");
  const collapsed = await block.evaluate((el) => {
    const ul = el.querySelector("ul") as HTMLElement;
    const r = ul.getBoundingClientRect();
    const li = [...ul.querySelectorAll("li")].map((x) => { const b = x.getBoundingClientRect(); return { w: Math.round(b.width), fully: b.right <= r.right + 1 }; });
    return { shown: li.length, scrollW: ul.scrollWidth, clientW: Math.round(r.width), items: li };
  });
  await block.screenshot({ path: "/home/ubuntu/.openclaw/workspace/reports/fav-col2.png" });
  await page.getByRole("button", { name: /alle 5 Favoriten anzeigen/ }).click();
  await page.waitForTimeout(400);
  const expanded = await block.evaluate((el) => {
    const wrap = el.querySelector("div.flex-wrap") as HTMLElement;
    const tops = [...wrap.children].map((c) => Math.round(c.getBoundingClientRect().top));
    const ws = [...wrap.children].map((c) => Math.round(c.getBoundingClientRect().width));
    return { items: tops.length, rows: new Set(tops).size, widths: ws };
  });
  await block.screenshot({ path: "/home/ubuntu/.openclaw/workspace/reports/fav-exp2.png" });
  console.log("FAV", JSON.stringify({ collapsed, expanded }));
});
