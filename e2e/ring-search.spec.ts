import { test, expect, type Page } from "@playwright/test";
import { APP_PATH, oeffneEinstellungen, schliesseEinstellungen, warteAufStabileBox } from "./helpers/app";
import { abstandZurMitte, freieHaltestelleKlicken, warteAufKarte } from "./helpers/map";

/**
 * Schnellwahl: nimmt den Platz der Suchmaske ein. Umgeschaltet wird in den
 * Einstellungen (Wunsch 16.12.) — der Zustand bleibt nach dem Neuladen.
 */
const FAVS = [
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", modes: "0,6,7" },
  { id: "66000210", name: "Bahnhof Meran", place: "Meran", modes: "0,6,7" },
];

async function umschalten(page: Page, ziel: "Schnellwahl" | "Suchmaske") {
  const sheet = await oeffneEinstellungen(page);
  // Wert und Wahl liegen wie bei den anderen Punkten: Eintrag -> Unterseite.
  await sheet.getByRole("button", { name: "Suche" }).click();
  await sheet.getByRole("button", { name: ziel }).click();
  // Die Auswahl laesst das Sheet offen; erst das X gibt den Blick frei.
  await schliesseEinstellungen(page);
}

async function zuRing(page: Page) {
  await umschalten(page, "Schnellwahl");
  const ring = page.getByTestId("ring-search");
  await expect(ring).toBeVisible();
  /*
    Warten, bis die Buehne wirklich gemessen ist (`data-layout="ready"` setzt
    `RingSearch` nach dem ersten Frame mit bekannter Breite). Vorher stehen die
    Kreise auf Ersatzpositionen; wer sie dann antippt oder zieht, greift
    daneben. Gemessen 22.12.: unter Last fielen „Ziehen auf das Plus" und
    „Faden schwingt" um, einzeln liefen sie durch.
  */
  await expect(ring.locator('[data-layout="ready"]')).toBeVisible();
}

async function zuMaske(page: Page) {
  await umschalten(page, "Suchmaske");
  await expect(page.locator("form[data-search-form]")).toBeVisible();
}

test("Schnellwahl: zwei Halte antippen oeffnet die Verbindungssuche", async ({ page }) => {
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, FAVS);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
  await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();

  // Ergebnis ist die normale Verbindungssuche.
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 45_000 });
});

test("zugeklappt: die Kreise stehen in einer Zeile und klappen wieder auf", async ({
  page,
  isMobile,
}) => {
  /*
    Zugeklappt bleibt die Schnellwahl bedienbar: die Kreise rutschen in eine
    Zeile (alle auf gleicher Hoehe), die Namen bleiben sichtbar, und der Pfeil
    klappt den Ring zurueck (Wunsch 16.12.). Zuklappen gibt es nur auf dem
    Telefon — auf dem Desktop steht die Karte immer offen.
  */
  test.skip(!isMobile, "Zuklappen gibt es nur auf dem Telefon");
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, FAVS);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
  await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 45_000 });

  await expect(ring).toHaveAttribute("data-compact", "1");
  const kreise = ring.locator("[data-ring-id]");
  await expect(kreise).toHaveCount(3);
  // Start und Ziel bleiben eingekreist und haengen an einer Kette.
  await expect(ring.locator("[data-chain]")).toHaveCount(1);
  await expect(ring.locator('[data-ring-id="66000468"] button.ring-2')).toHaveCount(1);
  await expect(ring.locator('[data-ring-id="66000210"] button.ring-2')).toHaveCount(1);
  /*
    Nur Start und Ziel bleiben stehen: alles andere tritt hinter den Faden
    zurueck und wird grau — wie die Haltestellen auf der Karte, sobald eine
    Route gezeigt wird (Wunsch 17.12.).
  */
  await expect(ring.locator('[data-ring-id="66000468"]')).not.toHaveAttribute("data-dim", "1");
  await expect(ring.locator('[data-ring-id="66000210"]')).not.toHaveAttribute("data-dim", "1");
  await expect(ring.locator('[data-ring-id="__here__"]')).toHaveAttribute("data-dim", "1");
  /*
    Zugeklappt gibt es nur die Lupe als Aktionskugel — sie bleibt hell und ist
    der Weg zu einem neuen Halt. Das Plus („Neuer Favorit") fehlt hier
    (Wunsch 21.12.).
  */
  await expect(ring.locator("[data-search]")).not.toHaveAttribute("data-dim", "1");
  await expect(ring.locator("[data-add]")).toHaveCount(0);
  // Der Name des Halts bleibt auch in der Zeile lesbar.
  await expect(ring.getByText("Bahnhof Bozen", { exact: true })).toBeVisible();
  /*
    Der Uebergang dauert einen Moment: erst wenn er durch ist, sitzen alle
    Kreise auf einer Hoehe. Deshalb warten statt einmal messen.
  */
  await expect
    .poll(async () =>
      new Set(
        await kreise.evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().y)),
        ),
      ).size,
    )
    .toBe(1);

  /*
    Aufgeklappt wird ueber die freie Flaeche der Leiste (der Pfeil ist weg).
    Rechts neben den Kreisen ist Platz.
  */
  const leiste = await ring.boundingBox();
  if (!leiste) throw new Error("Leiste nicht gefunden");
  await page.mouse.click(leiste.x + leiste.width - 16, leiste.y + leiste.height / 2);
  await expect(ring).toHaveAttribute("data-compact", "");
  await expect(kreise).toHaveCount(3);
});

test("Plus sucht einen Favoriten, langes Halten entfernt ihn", async ({ page }) => {
  /*
    Sechs aeussere Plaetze am Ring: solange einer frei ist, steht dort ein Plus
    mit einem Suchfeld wie in der Maske. Entfernt wird per langem Halten
    (Minus) (Wunsch 17.12./21.12.).
  */
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, FAVS);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  await expect(ring.locator("[data-ring-id]")).toHaveCount(3);

  /*
    Mit dem Suchfeld tritt der Ring zurueck: er ist ausgeblendet (`inert`,
    `aria-hidden`) und darum auch nicht ueber die Rolle erreichbar. Frueher
    blieb er bedienbar und die Karte wuchs nach oben (Vorgabe 22.12.).
  */
  await ring.getByRole("button", { name: "Neuer Favorit" }).click();
  await expect(ring.getByRole("button", { name: /Bahnhof Bozen/ })).toHaveCount(0);

  const feld = ring.getByPlaceholder("Haltestelle, Adresse, Straße");
  await expect(feld).toBeVisible();
  await feld.fill("Waltherplatz");
  await ring.getByRole("option", { name: /Waltherplatz/ }).first().click();

  await expect(ring.locator("[data-ring-id]")).toHaveCount(4);
  /*
    Die Kreise wandern nach dem Hinzufuegen an neue Plaetze (200 ms). Erst
    danach messen — sonst drueckt der Test dorthin, wo der Kreis eben noch war.
  */
  await page.waitForTimeout(500);

  // Langes Halten zeigt das Minus, das den Favoriten wieder entfernt.
  const kreis = ring.locator('[data-ring-id="66000468"] button');
  const box = await kreis.boundingBox();
  if (!box) throw new Error("Kreis nicht gefunden");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  /*
    Auf das Minus warten statt eine feste Zeit zu halten: der Timer des langen
    Druckens laeuft im Browser neben dem rAF-Faden und kann ein paar Millisekunden
    spaeter kommen (gemessen: ~120 ms).
  */
  const minus = ring.getByRole("button", { name: /Favorit entfernen/ });
  await minus.waitFor({ timeout: 5000 });
  await page.mouse.up();
  await minus.click();

  await expect(ring.locator("[data-ring-id]")).toHaveCount(3);
});

test("Ziehen auf das Plus sucht einen neuen Halt als Ziel", async ({ page }) => {
  /*
    Start auf einem Kreis, loslassen auf dem Plus: die Haltestellensuche geht
    in der Karte auf, das Feld hat den Fokus, und die gewaehlte Haltestelle
    wird Favorit und gleich Ziel der Verbindungssuche (Wunsch 17.12.).
  */
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, FAVS);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  const karteVorher = (await ring.boundingBox())!;
  const start = await warteAufStabileBox(ring.locator('[data-ring-id="66000468"] button'));
  const plus = await warteAufStabileBox(ring.getByRole("button", { name: "Neuer Favorit" }));
  if (!start || !plus) throw new Error("Kreise nicht gefunden");

  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 - 40, { steps: 4 });
  await page.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2, { steps: 6 });
  await page.mouse.up();

  const feld = ring.getByPlaceholder("Haltestelle, Adresse, Straße");
  await expect(feld).toBeVisible();
  // Fokus liegt im Feld (Tastatur geht auf).
  await expect(feld).toBeFocused();

  /*
    Das Feld steht IM Kartenfluss (Vorgabe 22.12.): kein Overlay, kein
    seitenweiter Blur. Der Ring tritt dafuer zurueck — die Karte wird mit
    Feld deutlich flacher, das Panel sitzt buendig im Innenabstand.
  */
  await page.waitForTimeout(400);
  const geometrie = await page.evaluate(() => {
    const card = document.querySelector("[data-search-card]")!;
    const menu = document.querySelector('[data-testid="ring-picker-menu"]')!;
    const stage = document.querySelector(".ring-stage")!;
    const c = card.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    return {
      pad: parseFloat(getComputedStyle(card).paddingLeft),
      card: { left: c.left, right: c.right, top: c.top, bottom: c.bottom, height: c.height },
      menu: { left: m.left, right: m.right, top: m.top, bottom: m.bottom },
      ringAusgeblendet: stage.closest("[inert]") !== null,
      ringHoehe: stage.closest("[inert]")?.getBoundingClientRect().height ?? -1,
      indikator: document.querySelector('[data-testid="search-mode-indicator"]') !== null,
    };
  });
  expect(Math.abs(geometrie.card.top - karteVorher.y)).toBeLessThan(0.5);
  expect(geometrie.card.height).toBeLessThan(karteVorher.height - 100);
  expect(geometrie.ringAusgeblendet).toBe(true);
  expect(geometrie.ringHoehe).toBeLessThan(1);
  // Der Modus-Indikator weicht mit dem Ring: kein Wechsel mitten im Tippen.
  expect(geometrie.indikator).toBe(false);
  expect(Math.abs(geometrie.menu.left - (geometrie.card.left + geometrie.pad))).toBeLessThan(1.5);
  expect(Math.abs(geometrie.card.right - geometrie.pad - geometrie.menu.right)).toBeLessThan(1.5);
  expect(Math.abs(geometrie.menu.top - (geometrie.card.top + geometrie.pad))).toBeLessThan(1.5);
  expect(geometrie.menu.bottom).toBeLessThan(geometrie.card.bottom);

  await feld.fill("Waltherplatz");
  await ring.getByRole("option", { name: /Waltherplatz/ }).first().click();

  // Neuer Favorit und Verbindungssuche von Bahnhof Bozen dorthin.
  await expect(page.locator("[data-sheet-row]").first()).toBeVisible({ timeout: 45_000 });
});

test("Lupe legt einen Halt nur temporaer an und sucht dorthin", async ({ page }) => {
  /*
    Wunsch 21.12.: Die Lupe oeffnet dasselbe Suchfeld wie das Plus, legt die
    Auswahl aber nur als Kugel an (kein Favorit) und sucht von einem Start
    aus direkt dorthin.
  */
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, FAVS);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  const favoritenVorher = await page.evaluate(() => localStorage.getItem("fahrplan:favorites"));

  await ring.getByRole("button", { name: "Ort suchen" }).click();
  const feld = ring.getByPlaceholder("Haltestelle, Adresse, Straße");
  await feld.fill("Waltherplatz");
  await ring.getByRole("option", { name: /Waltherplatz/ }).first().click();

  // Die Kugel steht am Ring, gespeichert wird aber nichts.
  await expect(ring.locator("[data-ring-id]")).toHaveCount(4);
  expect(await page.evaluate(() => localStorage.getItem("fahrplan:favorites"))).toBe(
    favoritenVorher,
  );

  // Als Ziel nutzen: Start antippen, dann die temporaere Kugel.
  await page.waitForTimeout(500);
  await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
  await ring.getByRole("button", { name: /Waltherplatz/ }).click();
  await expect(
    ring.locator("[data-ring-id]").filter({ hasText: "Waltherplatz" }),
  ).toHaveAttribute("data-goal", "1");
});

test("Faden ist ein gespanntes Band und graut Kugeln animiert aus", async ({ page }) => {
  /*
    Wunsch 19.12.: Der Verbindungsfaden ist ein straffes, gerades Band. Die
    uebrigen Kugeln grauen nicht schlagartig, sondern sichtbar animiert aus.
  */
  const DRITTER = { id: "66000939", name: "G. Rossini-Straße 12", place: "Leifers", modes: "0,6,7" };
  await page.addInitScript(
    (favorites) => {
      try {
        localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
      } catch {
        /* privater Modus */
      }
    },
    [...FAVS, DRITTER],
  );
  // Keine echte EFA-Antwort noetig: die Kette haengt schon am gesetzten Formular.
  await page.route("**/api/connections?*", (route) => route.fulfill({ json: { connections: [] } }));

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  await ring.getByRole("button", { name: /Bahnhof Bozen/ }).click();
  await ring.getByRole("button", { name: /Bahnhof Meran/ }).click();

  const chain = ring.locator("[data-chain]");
  await expect(chain).toHaveCount(1, { timeout: 5000 });

  const lies = () =>
    chain.evaluate((el) => {
      const path = el as SVGPathElement;
      const length = path.getTotalLength();
      const startPoint = path.getPointAtLength(0);
      const endPoint = path.getPointAtLength(length);
      const middle = path.getPointAtLength(length / 2);
      return {
        length,
        direct: Math.hypot(endPoint.x - startPoint.x, endPoint.y - startPoint.y),
        startX: startPoint.x,
        startY: startPoint.y,
        endX: endPoint.x,
        endY: endPoint.y,
        midX: middle.x,
        midY: middle.y,
      };
    });
  const abweichung = (punkt: Awaited<ReturnType<typeof lies>>) => {
    const dx = punkt.endX - punkt.startX;
    const dy = punkt.endY - punkt.startY;
    return Math.abs((punkt.midX - punkt.startX) * dy - (punkt.midY - punkt.startY) * dx) /
      Math.hypot(dx, dy);
  };

  // Die uebrigen Kugeln grauen mit sichtbarer Transition aus.
  const dritte = ring.locator('[data-ring-id="66000939"]');
  await expect(dritte).toHaveAttribute("data-dim", "1");
  const transition = await dritte.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      properties: style.transitionProperty,
      durations: style.transitionDuration.split(",").map((value) => parseFloat(value)),
    };
  });
  expect(transition.properties).toContain("filter");
  expect(transition.properties).toContain("opacity");
  expect(Math.max(...transition.durations)).toBeGreaterThanOrEqual(0.4);

  /*
    Die Auswahl reisst das Band kurz an (Wunsch 21.12.). Erst wenn es
    ausgeschwungen ist, steht es als starre, gerade Linie — kein Durchhang
    und kein Bogen: Laenge = direkter Weg.
  */
  await expect
    .poll(async () => ((await chain.getAttribute("d")) ?? "").includes("Q"), { timeout: 8000 })
    .toBe(false);
  const gerade = await lies();
  expect(Math.abs(gerade.length - gerade.direct)).toBeLessThan(0.5);
  expect(abweichung(gerade)).toBeLessThan(0.2);
});

test("Faden schwingt beim Loslassen wie eine Gitarrensaite und wird gerade", async ({
  page,
}) => {
  /*
    Wunsch 19.12.: Nach dem Loslassen schwingt das elastische Band quer zur
    Verbindung, klingt leicht und langsam aus und bleibt danach als starre,
    gespannte Linie stehen. Eine blosse Bewegung des Telefons wird nicht mehr
    ausgewertet.
  */
  const DRITTER = { id: "66000939", name: "G. Rossini-Straße 12", place: "Leifers", modes: "0,6,7" };
  await page.addInitScript(
    (favorites) => {
      try {
        localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
      } catch {
        /* privater Modus */
      }
    },
    [...FAVS, DRITTER],
  );
  await page.route("**/api/connections?*", (route) => route.fulfill({ json: { connections: [] } }));

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  const stage = ring.locator(".ring-stage");
  const stageBox = await warteAufStabileBox(stage);

  // Loslassen ohne Ziel: der Faden verschwindet weiterhin sofort.
  const loslassen = ring.locator(".ring-stage > svg path.ring-line:not([data-chain])");
  const start = await warteAufStabileBox(
    ring.getByRole("button", { name: /G\. Rossini-Straße 12/ }),
  );
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(stageBox.x + 24, stageBox.y + 24, { steps: 6 });
  await expect(loslassen).toHaveAttribute("d", /.+/);
  await page.mouse.up();
  await expect
    .poll(async () => (await loslassen.getAttribute("d")) ?? "", { timeout: 1000 })
    .toBe("");

  // Jetzt auf einen anderen Kreis ziehen und dort loslassen.
  const ziel = await warteAufStabileBox(ring.getByRole("button", { name: /Bahnhof Bozen/ }));
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(ziel.x + ziel.width / 2, ziel.y + ziel.height / 2, { steps: 10 });
  await page.mouse.up();

  const chain = ring.locator("[data-chain]");
  await expect(chain).toHaveCount(1, { timeout: 5000 });
  // Der angerissene Bogen besteht aus vielen weichen Segmenten.
  await expect
    .poll(async () => ((await chain.getAttribute("d")) ?? "").includes("Q"), { timeout: 3000 })
    .toBe(true);

  const lies = () =>
    chain.evaluate((el) => {
      const path = el as SVGPathElement;
      const length = path.getTotalLength();
      const startPoint = path.getPointAtLength(0);
      const endPoint = path.getPointAtLength(length);
      const middle = path.getPointAtLength(length / 2);
      return {
        length,
        direct: Math.hypot(endPoint.x - startPoint.x, endPoint.y - startPoint.y),
        startX: startPoint.x,
        startY: startPoint.y,
        endX: endPoint.x,
        endY: endPoint.y,
        midX: middle.x,
        midY: middle.y,
      };
    });
  const abweichung = (punkt: Awaited<ReturnType<typeof lies>>) => {
    const dx = punkt.endX - punkt.startX;
    const dy = punkt.endY - punkt.startY;
    return Math.abs((punkt.midX - punkt.startX) * dy - (punkt.midY - punkt.startY) * dx) /
      Math.hypot(dx, dy);
  };

  /*
    Ueber gut eine Sekunde messen: die Schwingung ist deutlich sichtbar. Der
    Wert haengt an der Buehnenhoehe (die Amplitude ist in px, gemessen wird im
    100er-viewBox) — 0,6 ist klar ueber der Ruhelage und nicht bloß Rauschen.
  */
  const ausschlaege: number[] = [];
  for (let messung = 0; messung < 10; messung += 1) {
    ausschlaege.push(abweichung(await lies()));
    await page.waitForTimeout(120);
  }
  expect(Math.max(...ausschlaege)).toBeGreaterThan(0.6);

  // Ausgeschwungen: der Pfad ist wieder eine einzige gerade Linie.
  await expect
    .poll(async () => ((await chain.getAttribute("d")) ?? "").includes("Q"), { timeout: 8000 })
    .toBe(false);
  const gerade = await lies();
  expect(Math.abs(gerade.length - gerade.direct)).toBeLessThan(0.5);
  expect(abweichung(gerade)).toBeLessThan(0.2);
});

test("Schnellwahl-Zustand bleibt nach Neuladen", async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  // Start: normale Maske.
  await expect(page.locator("form[data-search-form]")).toBeVisible();

  await zuRing(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  await expect(page.getByTestId("ring-search")).toBeVisible();

  // Zurueck zur Maske — auch das bleibt erhalten.
  await zuMaske(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  await expect(page.locator("form[data-search-form]")).toBeVisible();
});


test("zugeklappt: Maske und Schnellwahl sind gleich hoch, fuenf Kreise bleiben gross", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Zugeklappt gibt es nur auf dem Telefon");
  await page.addInitScript((favorites) => {
    try {
      localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
    } catch {
      /* privater Modus */
    }
  }, [...FAVS, { id: "66000939", name: "G. Rossini-Straße 12", place: "Leifers", modes: "0,6,7" }]);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);
  const maske = page.locator("form[data-search-form]");
  await expect(maske).toBeVisible();
  const maskHoehe = (await maske.boundingBox())!.height;

  await zuRing(page);
  const ring = page.getByTestId("ring-search");
  const treffer = await freieHaltestelleKlicken(page, isMobile);
  expect(treffer, "keine freie Haltestelle getroffen").not.toBeNull();
  await expect(ring).toHaveAttribute("data-compact", "1");
  await expect(ring).not.toHaveAttribute("data-small", "1");
  const ringHoehe = (await page.locator("[data-search-card]").boundingBox())!.height;
  expect(Math.abs(maskHoehe - ringHoehe)).toBeLessThan(0.5);

  // Kreise samt Beschriftung sitzen horizontal und vertikal mittig im Panel.
  const lage = await page.evaluate(() => {
    const card = document.querySelector("[data-search-card]")!;
    const stage = card.querySelector(".ring-stage")!.getBoundingClientRect();
    const kreise = [...card.querySelectorAll("[data-ring-id] button, [data-search] button")].map(
      (el) => el.getBoundingClientRect(),
    );
    const labels = [...card.querySelectorAll(".ring-label")].map((el) => el.getBoundingClientRect());
    const alle = [...kreise, ...labels];
    const left = Math.min(...alle.map((r) => r.left));
    const right = Math.max(...alle.map((r) => r.right));
    const top = Math.min(...alle.map((r) => r.top));
    const bottom = Math.max(...alle.map((r) => r.bottom));
    const cardRect = card.getBoundingClientRect();
    return {
      links: left - stage.left,
      rechts: stage.right - right,
      oben: top - stage.top,
      unten: stage.bottom - bottom,
      imPanel: left >= cardRect.left && right <= cardRect.right && bottom <= cardRect.bottom,
    };
  });
  expect(Math.abs(lage.links - lage.rechts)).toBeLessThanOrEqual(2);
  expect(Math.abs(lage.oben - lage.unten)).toBeLessThanOrEqual(2);
  expect(lage.imPanel).toBe(true);
});

test("ausgeklappt: Panels ohne festen Leerraum, Bedienknoepfe gleich gross", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Die Karten sind mobil");
  await page.addInitScript(
    ({ favorites, history }) => {
      try {
        localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites));
        localStorage.setItem("fahrplan:history", JSON.stringify(history));
      } catch {
        /* privater Modus */
      }
    },
    {
      favorites: [...FAVS, { id: "66000939", name: "G. Rossini-Straße 12", place: "Leifers" }],
      history: [
        {
          from: { id: "1", name: "Marienklink", place: "Bozen" },
          to: { id: "2", name: "Laas, Pfarrkirche", place: "Laas" },
          at: 1,
        },
      ],
    },
  );

  const messeKarte = (selector: string) =>
    page.evaluate((sel) => {
      const card = document.querySelector(sel) as HTMLElement | null;
      if (!card) return null;
      const rect = (el: Element | undefined) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { w: r.width, h: r.height };
      };
      const buttons = [...card.querySelectorAll("button")];
      const byLabel = (label: string) =>
        buttons.find((b) => {
          const aria = b.getAttribute("aria-label") ?? "";
          return aria === label || aria.startsWith(label);
        });
      const zeit = buttons.find(
        (b) =>
          b.getAttribute("aria-expanded") !== null &&
          (b.textContent ?? "").includes("jetzt"),
      );
      // Keine feste Mindesthoehe (23 rem) mehr: das Panel endet dicht unter
      // der Knopfreihe, statt einen grossen leeren Bereich zu zeigen.
      const sichtbar = [...card.querySelectorAll("button, input")].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 8 && r.height > 8;
      });
      const unten = Math.max(...sichtbar.map((el) => el.getBoundingClientRect().bottom));
      return {
        height: card.getBoundingClientRect().height,
        leerraum: card.getBoundingClientRect().bottom - unten,
        bus: rect(byLabel("Bus")),
        zug: rect(byLabel("Zug")),
        seilbahn: rect(byLabel("Seilbahn")),
        filter: rect(byLabel("Filter")),
        zeit: rect(zeit),
      };
    }, selector);

  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);
  // Normale Maske aufklappen.
  await page.locator("form[data-search-form]").dispatchEvent("pointerdown");
  await page.waitForTimeout(500);
  const maske = await messeKarte("form[data-search-form]");
  expect(maske).not.toBeNull();
  if (!maske) return;

  // Uhrzeit-Pille so hoch wie der Filterknopf; alle Verkehrsmittel gleich.
  expect(maske.zeit!.h).toBeCloseTo(maske.filter!.h, 1);
  expect(maske.bus!.w).toBeCloseTo(maske.filter!.w, 1);
  expect(maske.zug!.w).toBeCloseTo(maske.bus!.w, 1);
  expect(maske.seilbahn!.h).toBeCloseTo(maske.bus!.h, 1);
  expect(maske.leerraum).toBeLessThan(32);

  await zuRing(page);
  await page.waitForTimeout(500);
  const ring = await messeKarte("[data-testid='ring-search']");
  expect(ring).not.toBeNull();
  if (!ring) return;

  // Auch die Schnellwahl steht nicht mehr auf einer festen 23-rem-Hoehe.
  expect(ring.leerraum).toBeLessThan(32);

  // Die Namen bleiben oberhalb der Filterknoepfe (gemeldet 19.12.).
  const labelLage = await page.evaluate(() => {
    const ringEl = document.querySelector("[data-testid='ring-search']");
    if (!ringEl) return null;
    const labels = [...ringEl.querySelectorAll<HTMLElement>(".ring-label")];
    const filter = [...ringEl.querySelectorAll<HTMLElement>("button")].find((button) =>
      (button.getAttribute("aria-label") ?? "").startsWith("Bus"),
    );
    if (!filter || labels.length === 0) return null;
    return {
      labelsBottom: Math.max(...labels.map((el) => el.getBoundingClientRect().bottom)),
      filterTop: filter.getBoundingClientRect().top,
    };
  });
  expect(labelLage).not.toBeNull();
  expect(labelLage!.labelsBottom).toBeLessThan(labelLage!.filterTop - 4);
  expect(ring.zeit!.h).toBeCloseTo(ring.filter!.h, 1);
  expect(ring.bus!.w).toBeCloseTo(ring.filter!.w, 1);
  expect(ring.zug!.w).toBeCloseTo(ring.bus!.w, 1);
  expect(ring.seilbahn!.h).toBeCloseTo(ring.bus!.h, 1);

  // Identische Schaltregel: das letzte Verkehrsmittel bleibt an.
  const card = page.getByTestId("ring-search");
  const bus = card.getByRole("button", { name: "Bus" });
  const zug = card.getByRole("button", { name: "Zug" });
  const seilbahn = card.getByRole("button", { name: "Seilbahn" });
  await bus.click();
  await zug.click();
  await expect(bus).toHaveAttribute("aria-pressed", "false");
  await expect(zug).toHaveAttribute("aria-pressed", "false");
  await expect(seilbahn).toHaveAttribute("aria-pressed", "true");
  await seilbahn.click();
  await expect(seilbahn).toHaveAttribute("aria-pressed", "true");
});

test("ausgeklappt ohne Favoriten: Schnellwahl so hoch wie die Suchmaske", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Die Karten sind mobil");
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);
  await page.locator("form[data-search-form]").dispatchEvent("pointerdown");
  await page.waitForTimeout(500);
  const maskeHoehe = (await page.locator("form[data-search-form]").boundingBox())!.height;

  await zuRing(page);
  await page.waitForTimeout(500);
  const ring = page.getByTestId("ring-search");
  const ringHoehe = (await ring.boundingBox())!.height;
  expect(Math.abs(maskeHoehe - ringHoehe)).toBeLessThan(0.5);

  // Kreis und Beschriftungen bleiben in der kuerzeren Buehne.
  const lage = await page.evaluate(() => {
    const card = document.querySelector("[data-testid='ring-search']")!;
    const stage = card.querySelector(".ring-stage")!.getBoundingClientRect();
    const elemente = [
      ...card.querySelectorAll(
        "[data-ring-id] button, [data-search] button, [data-add] button, .ring-label",
      ),
    ].map((el) => el.getBoundingClientRect());
    return {
      oben: Math.min(...elemente.map((r) => r.top)) - stage.top,
      unten: stage.bottom - Math.max(...elemente.map((r) => r.bottom)),
    };
  });
  expect(lage.oben).toBeGreaterThanOrEqual(0);
  expect(lage.unten).toBeGreaterThanOrEqual(0);
});

test("Haltestelle auf der Karte antippen klappt den Ring zur Zeile", async ({ page, isMobile }) => {
  test.skip(!isMobile, "der Ring klappt nur mobil zur Zeile");
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);
  await zuRing(page);

  const ring = page.getByTestId("ring-search");
  await expect(ring).toHaveAttribute("data-compact", "");

  const treffer = await freieHaltestelleKlicken(page, isMobile);
  expect(treffer, "keine freie Haltestelle getroffen").not.toBeNull();
  await expect(page.locator(".maplibregl-popup")).toBeVisible({ timeout: 10_000 });

  await expect(ring).toHaveAttribute("data-compact", "1");
  await expect
    .poll(async () => await abstandZurMitte(page), { timeout: 5_000 })
    .toBeLessThan(60);
});
