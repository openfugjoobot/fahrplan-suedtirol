import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";

/**
 * Adressen und Straßen lassen sich in BEIDEN Suchmasken als Favorit speichern
 * (Wunsch 17.12.). Die Vorschläge kommen hier aus einer festen Antwort, damit
 * der Test nicht von der Live-Suche abhängt.
 */
const PLACES = [
  { id: "streetID:28:1", name: "Neumarkt, Hauptplatz 1", place: "Neumarkt", kind: "address" },
  { id: "streetID:67::", name: "Hauptplatz", place: "Auer", kind: "street" },
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", kind: "stop", modes: "0,6,7" },
];

async function mockPlaces(page: Page) {
  await page.route("**/api/stops?*", async (route) => {
    if (route.request().url().includes("coord=")) {
      await route.fulfill({ json: { stops: [] } });
      return;
    }
    await route.fulfill({ json: { stops: PLACES } });
  });
}

async function gespeicherteFavoriten(page: Page) {
  return page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{
        id: string;
        kind?: string;
      }>;
    } catch {
      return [];
    }
  });
}

test("Suchmaske: Adresse und Strasse per Stern als Favorit speichern", async ({ page }) => {
  await mockPlaces(page);
  await page.goto(APP_PATH);
  await expect(page.locator("form[data-search-form]")).toBeVisible();

  const feld = page.getByRole("combobox", { name: "Start" });
  await feld.click();
  await feld.fill("Hauptplatz");
  await expect(page.getByRole("option").first()).toBeVisible({ timeout: 10_000 });

  // Der Stern steht NEBEN dem `option`-Knopf in derselben Zeile.
  const adresse = page.locator("li").filter({ hasText: "Neumarkt" }).first();
  await adresse.getByRole("button", { name: "Zu Favoriten hinzufügen" }).click();
  await expect(adresse.getByRole("button", { name: "Aus Favoriten entfernen" })).toBeVisible();

  const strasse = page.locator("li").filter({ hasText: "Auer" }).first();
  await strasse.getByRole("button", { name: "Zu Favoriten hinzufügen" }).click();

  await expect
    .poll(async () => (await gespeicherteFavoriten(page)).map((eintrag) => eintrag.kind))
    .toEqual(expect.arrayContaining(["address", "street"]));
});

test("Suchmaske: kompakte Favoriten, Drag and Drop und Hoechstgrenze zehn", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Die aufgeklappte Favoritenliste wird mobil geprueft");
  const favorites = Array.from({ length: 10 }, (_, i) => ({
    id: `halt-${i}`,
    name: `Halt ${i}`,
    place: "Bozen",
  }));
  await page.addInitScript((liste) => {
    try {
      localStorage.setItem("fahrplan:favorites", JSON.stringify(liste));
    } catch {
      /* privater Modus */
    }
  }, favorites);
  await mockPlaces(page);
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  await page.locator("form[data-search-form]").dispatchEvent("pointerdown");
  await page.getByRole("button", { name: "alle 10 Favoriten anzeigen" }).click();

  const items = page.locator("[data-favorite-id]");
  await expect(items).toHaveCount(10);
  // Die aufgeklappte Liste ist in der Hoehe begrenzt und scrollt intern.
  const listBox = await items.first().evaluate((el) => {
    const parent = el.parentElement!;
    return {
      overflow: getComputedStyle(parent).overflowY,
      scrollable: parent.scrollHeight > parent.clientHeight + 1,
    };
  });
  expect(listBox).toEqual({ overflow: "auto", scrollable: true });
  // Kompakte Pillen stehen je nach Platz nebeneinander (mindestens zwei in einer Zeile).
  const tops = await items.evaluateAll((els) =>
    els.map((el) => Math.round(el.getBoundingClientRect().top)),
  );
  const proZeile = new Map<number, number>();
  for (const top of tops) proZeile.set(top, (proZeile.get(top) ?? 0) + 1);
  expect(Math.max(...proZeile.values())).toBeGreaterThanOrEqual(2);

  // Ziehen: erster Favorit wandert auf den dritten Platz.
  const erste = (await items.nth(0).boundingBox())!;
  const dritte = (await items.nth(2).boundingBox())!;
  await page.mouse.move(erste.x + 20, erste.y + erste.height / 2);
  await page.mouse.down();
  await page.mouse.move(dritte.x + 20, dritte.y + dritte.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const list = JSON.parse(localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{
          id: string;
        }>;
        return { first: list[0]?.id, length: list.length };
      }),
    )
    .toMatchObject({ length: 10 });
  const ersterNachher = await page.evaluate(
    () =>
      (JSON.parse(localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{ id: string }>)[0]
        ?.id,
  );
  expect(ersterNachher).not.toBe("halt-0");

  // Elf geht nicht: bei zehn Favoriten ist der Stern gesperrt.
  const feld = page.getByRole("combobox", { name: "Start" });
  await feld.fill("Hauptplatz");
  const adresse = page.locator("li").filter({ hasText: "Neumarkt" }).first();
  await expect(adresse).toBeVisible({ timeout: 10_000 });
  await expect(
    adresse.getByRole("button", { name: "Höchstens 10 Favoriten speicherbar" }),
  ).toBeDisabled();
});

test("Schnellwahl: Adresse und Strasse ueber das Plus als Favorit speichern", async ({ page }) => {
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:search-mode", "ring");
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, [
    { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,6,7" },
    { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,6,7" },
  ]);
  await mockPlaces(page);
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });

  const ring = page.getByTestId("ring-search");
  await expect(ring).toBeVisible({ timeout: 10_000 });

  /*
    Mobil startet die Schnellwahl zugeklappt. Das Plus („Neuer Favorit") gibt
    es nur aufgeklappt (Wunsch 21.12.) — also erst die Leiste aufklappen.
  */
  if ((await ring.getAttribute("data-compact")) === "1") {
    const leiste = (await ring.boundingBox())!;
    await page.mouse.click(leiste.x + leiste.width - 16, leiste.y + leiste.height / 2);
    await expect(ring).toHaveAttribute("data-compact", "");
  }

  await ring.getByRole("button", { name: "Neuer Favorit" }).click();
  const feld = ring.getByPlaceholder("Haltestelle, Adresse, Straße");
  await feld.fill("Hauptplatz");
  const adresse = ring.getByRole("option").filter({ hasText: "Neumarkt" }).first();
  await expect(adresse).toBeVisible({ timeout: 10_000 });
  await adresse.click();

  await expect(ring.getByRole("button", { name: /Neumarkt, Hauptplatz 1/ })).toBeVisible();

  await ring.getByRole("button", { name: "Neuer Favorit" }).click();
  const feld2 = ring.getByPlaceholder("Haltestelle, Adresse, Straße");
  await feld2.fill("Hauptplatz");
  const strasse = ring.getByRole("option").filter({ hasText: "Auer" }).first();
  await expect(strasse).toBeVisible({ timeout: 10_000 });
  await strasse.click();

  await expect(ring.getByRole("button", { name: /Auer, Hauptplatz/ })).toBeVisible();
  await expect
    .poll(async () => (await gespeicherteFavoriten(page)).map((eintrag) => eintrag.kind))
    .toEqual(expect.arrayContaining(["address", "street"]));
});

test("Schnellwahl: Stern im Suchfeld speichert den Favoriten", async ({ page }) => {
  /*
    Wunsch 21.12.: Favoriten entstehen in der Schnellwahl ueber den Stern im
    Suchfeld (wie in der normalen Maske) — die Kugel erscheint sofort am Ring.
  */
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:search-mode", "ring");
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, [
    { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,6,7" },
    { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,6,7" },
  ]);
  await mockPlaces(page);
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });

  const ring = page.getByTestId("ring-search");
  await expect(ring).toBeVisible({ timeout: 10_000 });

  await ring.getByRole("button", { name: "Ort suchen" }).click();
  const feld = ring.getByPlaceholder("Haltestelle, Adresse, Straße");
  await feld.fill("Hauptplatz");
  // Der Stern steht neben dem Option-Knopf in derselben Zeile, nicht darin.
  await ring
    .locator("li")
    .filter({ hasText: "Neumarkt" })
    .getByRole("button", { name: "Zu Favoriten hinzufügen" })
    .click();

  await expect(ring.locator('[data-ring-id="streetID:28:1"]')).toHaveCount(1);
  await expect
    .poll(async () => (await gespeicherteFavoriten(page)).map((eintrag) => eintrag.id))
    .toContain("streetID:28:1");
});
