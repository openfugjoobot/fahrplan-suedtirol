#!/usr/bin/env node
/**
 * Screenshots der Landing Page aufnehmen — je Sprache und je Farbschema.
 *
 * Ergebnis: `public/landing/mockups/<ansicht>-<schema>-<sprache>.png`
 *   schema:   light | dark
 *   sprache:  de | it | en
 *
 * Aufruf (Dev-Server muss laufen, Standardport 3200):
 *   node scripts/capture-landing-v2.mjs
 *   BASE=http://127.0.0.1:3200 node scripts/capture-landing-v2.mjs
 *
 * Warum je Sprache: die Landing Page zeigt die Screenshots in der Sprache des
 * Abschnitts. Mit deutschen Bildern auf `/it/landing` stand die halbe Oberfläche
 * auf Deutsch (gemeldet 31.10.).
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3200";
const OUT = "public/landing/raw";
const VIEWPORT = { width: 390, height: 844 };
const SPRACHEN = (process.env.SPRACHEN ?? "de,it,en").split(",");
const SCHEMATA = ["light", "dark"];

/* Pfad der Auskunft je Sprache — muss zu `APP_PATH` in `src/i18n/config.ts` passen. */
const APP = { de: "/de/fahrplan", it: "/it/orari", en: "/en/timetable" };

/* Woerter, mit denen die Skripte die Felder fuellen. */
/*
  `halt` ist nicht `start`: fuer die Abfahrten braucht es eine Haltestelle mit
  echten Abfahrten, und "Bozen" ist als Eingabe zu mehrdeutig — der erste
  Vorschlag trifft nicht zuverlaessig den Bahnhof (gemessen 05.11.: die
  Aufnahme landete auf der Startansicht, weil der Bahnsteig nicht offen war).
*/
const WOERTER = {
  de: {
    start: { q: "Bahnhof Bozen", name: "Bahnhof Bozen" },
    halt: { q: "Bahnhof Mals", name: "Bahnhof Mals" },
    ziel: { q: "Bahnhof Brixen", name: "Bahnhof Brixen" },
    suche: "Meldungen",
  },
  /* Italienisch heisst die Haltestelle in EFA "Stazione di Malles" (nicht
     "Stazione Malles") — die API liefert bei der kuerzeren Form keinen Treffer,
     deshalb blieb abfahrten-it bisher leer. */
  it: {
    start: { q: "Stazione di Bolzano", name: "Stazione di Bolzano" },
    halt: { q: "Stazione di Malles", name: "Stazione di Malles" },
    ziel: { q: "Stazione di Bressanone", name: "Stazione di Bressanone" },
    suche: "Avvisi",
  },
  /*
    EN sucht englisch, die Haltestellen heissen in EFA aber italienisch.
    `q` und `name` sind deshalb getrennt: "Bressanone station" trifft die
    Haltestelle "Stazione di Bressanone" erst an dritter Stelle (vorher stand
    hier "Brixen station", das gar keinen Bahnhof liefert — siehe
    `waehleVorschlag`).
  */
  en: {
    start: { q: "Bolzano station", name: "Stazione di Bolzano" },
    halt: { q: "Malles station", name: "Stazione di Malles" },
    ziel: { q: "Bressanone station", name: "Stazione di Bressanone" },
    suche: "Alerts",
  },
};

/**
 * Blendet Karten-Bedienelemente und Dev-Overlays aus.
 *
 * Wird vor JEDEM Bild gesetzt, nicht nur einmal: nach `page.goto` ist ein
 * frueher injiziertes `addStyleTag` weg, und dann standen Kompass, Massstab
 * und Attribution wieder im Bild (gesehen an alten Mockups: N-Kreis unten
 * links, „500 m" rechts). Ein Marketing-Screenshot zeigt die App, nicht ihre
 * Debug-Werkzeuge.
 */
async function bedienungAusblenden(page) {
  await page
    .addStyleTag({
      content: `
      .maplibregl-ctrl, .maplibregl-ctrl-attrib { display: none !important; }

      /*
        Eigener „Nach Norden ausrichten"-Knopf der App (Kreis mit N unten
        links). Er ist echte Bedienung, aber kein Inhalt: im Screenshot sieht
        er aus wie ein Fleck ueber der Karte (gemeldet 19.11.). Ausgeblendet
        ueber die Beschriftung, damit es in allen drei Sprachen greift — die
        Klassen sind Utility-Klassen und damit nicht stabil genug.
      */
      button[aria-label="Nach Norden ausrichten"],
      button[aria-label="Face north"],
      button[aria-label="Orienta a nord"] { display: none !important; }

      /* Installations-Hinweis („Als App installieren"), falls er trotz
         nobanner-Parameter einmal erscheint. */
      [data-testid="install-bar"] { display: none !important; }

      /* Next.js Dev-Overlay (N 1 Issue etc.) — nur im Dev-Server sichtbar */
      nextjs-portal, .nextjs-toast, [data-nextjs-dialog],
      #__next-build-watcher, .nextjs-container-errors,
      .nextjs-static-indicator-toast-icon,
      [data-nextjs-router-announcer] + * { display: none !important; }
    `,
    })
    .catch(() => {});
}

/**
 * Auskunft laden und warten, bis sie steht.
 *
 * Bewusst nicht `networkidle`: Die App haelt im Hintergrund Anfragen offen
 * (Abfahrten laden alle 30 s nach, Fahrzeuge im Takt). Dann gilt die Seite nie
 * als "idle", und `goto` lief reproduzierbar in den 45-s-Timeout — beim zweiten
 * Aufruf einer Sitzung fast immer (gemessen 08.12.: vier von sechs Laeufen
 * brachen ab, drei Ansichten je Lauf fehlten). `load` feuert, sobald das
 * Dokument steht; die Daten holt die App danach selbst, und die Aufnahme
 * wartet unten noch einmal 1,2 s.
 */
async function oeffne(page, url, ms = 4500) {
  await page.goto(url, { waitUntil: "load", timeout: 45_000 });
  await page.waitForTimeout(ms);
}

async function aufnehmen(name, page, schema, sprache) {
  await bedienungAusblenden(page);
  await page.waitForTimeout(1200);
  const datei = `${OUT}/${name}-${schema}-${sprache}.png`;
  await page.screenshot({ path: datei });
  console.log(`  ${datei}`);
}

/**
 * Prueft VOR dem Ausloesen, ob die Ansicht wirklich das zeigt, was der Name
 * behauptet. Ohne diese Pruefung entstanden Bilder, die nur die Startansicht
 * zeigten, weil ein Klick still fehlschlug (gemessen 05.11.: `abfahrten` war
 * ein leeres Suchformular, `umkreis` byte-gleich mit `karte`).
 *
 * `muster` sind reguläre Ausdrücke, die im sichtbaren Text ALLE zutreffen
 * müssen; `verboten` keine.
 */
async function zeigeNurWenn(page, name, muster, verboten = []) {
  /*
    Bewusst der Sheet-Bereich, nicht `body`: im Body stehen Kopfzeile,
   Meldungs-Badge und Banner — deren Uhrzeiten bestehen ein Muster wie
    `\d{1,2}:\d{2}` auch dann, wenn gar kein Blatt offen ist. Genau daran ist
    die erste Fassung dieser Pruefung gescheitert (05.11.: `abfahrten` zeigte
    weiter die Startansicht und galt als "ok").
  */
  const sheet = page.locator(".fp-sheet").first();
  const hatSheet = await sheet.isVisible({ timeout: 1500 }).catch(() => false);
  const text = hatSheet
    ? await sheet.innerText().catch(() => "")
    : await page.locator("body").innerText().catch(() => "");
  const fehlt = muster.filter((r) => !r.test(text));
  const da = verboten.filter((r) => r.test(text));
  if (fehlt.length || da.length) {
    console.warn(
      `  ! ${name} uebersprungen — Ansicht zeigt nicht, was der Name sagt ` +
        `(fehlt: ${fehlt.join(", ") || "nichts"}${da.length ? `, unerwartet: ${da.join(", ")}` : ""}).`,
    );
    return false;
  }
  return true;
}

/**
 * Vorschlag mit dem erwarteten Namen waehlen (die Liste nutzt role=option).
 *
 * `erwartet` ist der Haltestellenname, den EFA liefern soll (erste Zeile der
 * Option). Der gewinnt vor jeder Heuristik: „Bressanone station" (EN) hat
 * „Via Stazione" vor „Stazione di Bressanone" in der Liste, und „Brixen
 * station" lieferte sogar „Stazione di Brindisi Centrale" (Brindisi, 800 km
 * entfernt) — damit stand in `verbindungen`/`details` nur „No connection
 * found", und `details` fehlte ganz (gemessen 08.12.).
 *
 * Ohne exakten Treffer gilt weiter die alte Regel: ein Treffer, der wie eine
 * Haltestelle aussieht („Stazione di …", „Bahnhof …"), sonst der erste.
 */
async function waehleVorschlag(page, erwartet) {
  const optionen = page.locator('[role="option"]');
  if (!(await optionen.first().isVisible({ timeout: 5000 }).catch(() => false))) return false;
  const texte = await optionen.allInnerTexts().catch(() => []);
  const ersteZeile = (t) => (t.split("\n")[0] ?? "").trim();

  const exakt = texte.findIndex((t) => ersteZeile(t) === erwartet);
  if (exakt >= 0) {
    await optionen.nth(exakt).click();
    await page.waitForTimeout(2500);
    return true;
  }

  console.warn(`  ! exakter Vorschlag "${erwartet}" fehlt — nehme die erste Haltestelle.`);
  const anzahl = texte.length;
  let ziel = 0;
  for (let i = 0; i < Math.min(anzahl, 6); i += 1) {
    const text = texte[i] ?? "";
    if (/Stazione|Bahnhof|Station/i.test(text)) {
      ziel = i;
      break;
    }
  }
  await optionen.nth(ziel).click();
  await page.waitForTimeout(2500);
  return true;
}

/**
 * Erste echte Abfahrtszeile antippen und zurueckmelden, ob es geklappt hat.
 *
 * Kriterium ist die Uhrzeit im Text: die Zeilen der Abfahrtsliste beginnen mit
 * „11:16", „2 min" oder „jetzt"; Kopfzeilen und Knoepfe tragen keine. Ein fester
 * Selektor auf `li` traf zuletzt die Favoritenzeile und oeffnete nichts
 * (gemessen 31.10.).
 */
async function klickAbfahrtszeile(page) {
  /*
    Auswahl seit 05.11. gezielt: die ersten Buttons im Blatt sind Kopfzeile,
    Meldungs-Akkordeon und "Details ansehen" — die enthalten ebenfalls eine
    Uhrzeit und bestehen das alte Muster. Zeilen erkennt man am Linien-Badge
    und daran, dass zwei Uhrzeiten darin stehen (Abfahrt → Ankunft). Ab Index
    2 suchen, das ist die erste Fahrtenzeile.
  */
  const kandidaten = page.locator(".fp-sheet button").filter({ hasText: /(^|\s)(jetzt|\d+\s*min|\d{1,2}:\d{2})/ });
  const n = await kandidaten.count();
  for (let i = 2; i < Math.min(n, 8); i += 1) {
    const k = kandidaten.nth(i);
    if (!(await k.isVisible().catch(() => false))) continue;
    await k.scrollIntoViewIfNeeded().catch(() => {});
    await k.click().catch(() => {});
    await page.waitForTimeout(4000);
    /*
      Verlauf offen? Das Blatt nennt die Haltestellen mit Zeiten, aber weder
      "Steig" noch "Haltestellenfolge" — deshalb zaehlen wir stattdessen: ein
      zweites sichtbares Blatt, in dem mindestens drei Uhrzeiten stehen und
      mehr als drei Haltestellen mit Komma davor. Genau das unterscheidet es
      von der Abfahrtsliste (dort eine Uhrzeit pro Zeile mit Linien-Badge).
    */
    const blaetter = page.locator(".fp-sheet");
    const anzahl = await blaetter.count();
    for (let j = anzahl - 1; j >= 0; j -= 1) {
      const b = blaetter.nth(j);
      if (!(await b.isVisible().catch(() => false))) continue;
      const text = await b.innerText().catch(() => "");
      const uhrzeiten = (text.match(/\d{1,2}:\d{2}/g) ?? []).length;
      const orte = (text.match(/^[A-ZÄÖÜ][^\n]*, [^\n]+$/gm) ?? []).length;
      if (uhrzeiten >= 3 && orte >= 3) return true;
    }
  }
  return false;
}

/** Alle Blätter schliessen (Escape, dann Zurueck-Knopf, wenn vorhanden). */
async function zurueck(page) {
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(600);
  const zurueckKnopf = page.locator(".fp-sheet button").filter({ hasText: /Zurück|Indietro|Back/i }).first();
  if (await zurueckKnopf.isVisible({ timeout: 800 }).catch(() => false)) {
    await zurueckKnopf.click().catch(() => {});
    await page.waitForTimeout(800);
  }
}

async function lauf(browser, sprache, schema) {
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: schema, locale: sprache === "de" ? "de-DE" : sprache === "it" ? "it-IT" : "en-GB" });
  const page = await ctx.newPage();
  /*
    `?nobanner`: Der Installations-Hinweis („Als App installieren") erscheint
    nach 60 s von selbst und schob in den spaeteren Ansichten eines Laufs die
    Kopfzeile nach unten (gesehen 08.12. in `filter`). Die App kennt den
    Schalter ausdruecklich (`InstallPrompt`), deshalb braucht das Skript ihn
    nicht wegzuklicken — und die Aufnahme zeigt ihn gar nicht erst.
  */
  const app = `${BASE}${APP[sprache]}?nobanner=1`;
  const w = WOERTER[sprache];

  console.log(`\n=== ${sprache} / ${schema} ===`);

  /* --- Karte + Suche: Startansicht --- */
  await oeffne(page, app, 5000);
  await aufnehmen("karte", page, schema, sprache);
  /*
    `umkreis` war bis 05.11. eine zweite Aufnahme derselben Ansicht (byte-gleich
    mit `karte`), trug aber die Beschriftung "Haltestelle mit Abfahrten".
    Wird jetzt weiter unten mit den echten Abfahrten aufgenommen.
  */

  const from = page.getByRole("combobox").first();
  await from.click();
  await page.waitForTimeout(400);
  await from.fill(w.halt.q);
  await page.waitForTimeout(2500);
  /*
    Screenshot erst MIT Vorschlagsliste (so heisst die Ansicht "Suche mit
    Vorschlaegen"), danach direkt den ersten Vorschlag waehlen.

    Frueher stand hier Escape, um die Liste zu schliessen — seit dem
    Suchblatt-Umbau schliesst Escape das ganze Blatt, danach war das Feld weg
    und die Haltestelle wurde nie geoeffnet (gemessen 05.11.: `abfahrten` und
    `verlauf` zeigten die Startansicht).
  */
  await aufnehmen("suche", page, schema, sprache);
  if (!(await waehleVorschlag(page, w.halt.name))) {
    console.warn("  ! kein Vorschlag waehlbar — Haltestelle nicht geoeffnet.");
  }

  /* --- Abfahrten der gewaehlten Haltestelle --- */
  /*
    Auf die geladene Liste warten statt blind 3 s: bei IT und EN war das Blatt
    danach noch am Laden, und die Aufnahme wurde als „zeigt nicht, was der
    Name sagt" verworfen (gemessen 08.12.).
  */
  await page
    .locator(".fp-sheet")
    .first()
    .getByText(/\d{1,2}:\d{2}/)
    .first()
    .waitFor({ timeout: 12_000 })
    .catch(() => {});
  await page.waitForTimeout(800);
  /* Ohne diese Pruefung landete hier die Startansicht (05.11.). */
  if (await zeigeNurWenn(page, "abfahrten", [/Abfahrten|Partenze|Departures/i, /\d{1,2}:\d{2}/])) {
    await aufnehmen("abfahrten", page, schema, sprache);
    /* Dieselbe Ansicht, eigenstaendiger Name: Haltestelle mit Abfahrten. */
    await aufnehmen("umkreis", page, schema, sprache);
  }

  /* --- Fahrzeugverlauf: eine Abfahrtszeile im Blatt antippen --- */
  const verlauf = await klickAbfahrtszeile(page);
  if (verlauf) {
    await page.waitForTimeout(4000);
    /*
      Die Pruefung sitzt auf dem sichtbaren Blatt-TEXT; das Verlaufsblatt
      traegt weder "Steig" noch "Haltestellenfolge", nur Haltestellen mit
      Uhrzeiten. Deshalb dieselbe Zaehlung wie in `klickAbfahrtszeile`.
    */
    if (await zeigeNurWenn(page, "verlauf", [/\d{1,2}:\d{2}/, /, /])) {
      await aufnehmen("verlauf", page, schema, sprache);
    }
    await zurueck(page);
    /* Nach dem Zurueckgehen ist das Abfahrtsblatt wieder offen — erst dort
       aufnehmen, nicht auf der Karte. */
    await page.waitForTimeout(2500);
  } else {
    console.warn("  ! verlauf nicht aufgenommen — keine Abfahrtszeile liess sich oeffnen.");
  }

  /* --- Meldungen --- */
  const meld = page.locator("header button").filter({ hasText: new RegExp(w.suche, "i") }).first();
  if (await meld.isVisible({ timeout: 2000 }).catch(() => false)) {
    await meld.click();
    await page.waitForTimeout(3000);
    await aufnehmen("meldungen", page, schema, sprache);
    await meld.click();
    await page.waitForTimeout(800);
  }

  /*
    --- Fahrzeuge auf der Karte (live) ---

    Seit Nov 2026 stehen die Fahrzeugpositionen auf der Karte. Der Schalter
    sitzt im Zahnrad-Menue (`menuitemcheckbox`), das Menue bleibt offen —
    deshalb nach dem Haken Escape, sonst steht es im Bild.

    Vorher frisch laden: an dieser Stelle ist noch das Verlaufs- bzw.
    Abfahrtsblatt offen, und dann zeigt der „Fahrzeuge"-Screenshot das Blatt
    statt der Karte (gesehen im ersten Lauf am 19.11.).
  */
  await oeffne(page, app, 5000);
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(600);
  const einstellungen = page
    .getByRole("button", { name: /Einstellungen|Impostazioni|Settings/i })
    .first();
  if (await einstellungen.isVisible({ timeout: 3000 }).catch(() => false)) {
    await einstellungen.click().catch(() => {});
    await page.waitForTimeout(1200);
    const fahrzeuge = page
      .getByRole("menuitemcheckbox", { name: /Fahrzeuge|Mezzi|Veicoli|Vehicles/i })
      .first();
    if (await fahrzeuge.isVisible({ timeout: 2500 }).catch(() => false)) {
      const an = await fahrzeuge.getAttribute("aria-checked");
      if (an !== "true") await fahrzeuge.click().catch(() => {});
      await page.keyboard.press("Escape").catch(() => {});
      await page.waitForTimeout(7000);
      /* Pruefen statt hoffen: Fahrzeuge sind GeoJSON in der WebGL-Flaeche,
         im DOM unsichtbar. `window.__map` ist der Debug-Griff der App. */
      const anzahl = await page
        .evaluate(() => {
          const m = window.__map;
          if (!m) return -1;
          const ids = ["vehicles-dot", "vehicles-cluster", "vehicles"].filter((id) => m.getLayer(id));
          return ids.reduce((sum, id) => sum + m.queryRenderedFeatures({ layers: [id] }).length, 0);
        })
        .catch(() => -1);
      /* Und pruefen, dass WIRKLICH die Karte zu sehen ist, nicht ein Blatt. */
      const blattOffen = await page
        .locator(".fp-sheet")
        .first()
        .isVisible({ timeout: 800 })
        .catch(() => false);
      if (anzahl > 0 && !blattOffen) {
        await aufnehmen("fahrzeuge", page, schema, sprache);
      } else {
        console.warn(
          `  ! fahrzeuge uebersprungen — Fahrzeuge ${anzahl}, Blatt offen: ${blattOffen}.`,
        );
      }
    } else {
      await page.keyboard.press("Escape").catch(() => {});
      console.warn("  ! fahrzeuge uebersprungen — Schalter nicht gefunden.");
    }
  }

  /* --- Verbindungssuche --- */
  await oeffne(page, app, 4000);
  const f2 = page.getByRole("combobox").first();
  await f2.click();
  await f2.fill(w.start.q);
  await page.waitForTimeout(2500);
  await waehleVorschlag(page, w.start.name);
  const t2 = page.getByRole("combobox").nth(1);
  await t2.click();
  await t2.fill(w.ziel.q);
  await page.waitForTimeout(2500);
  await waehleVorschlag(page, w.ziel.name);
  await page.waitForTimeout(4000);
  await aufnehmen("verbindungen", page, schema, sprache);

  /* --- Verbindungsdetail: erste Trefferzeile --- */
  const treffer = page.locator(".fp-sheet button").filter({ hasText: /\d{1,2}:\d{2}/ });
  if ((await treffer.count()) > 0) {
    await treffer.first().click();
    await page.waitForTimeout(4000);
    await aufnehmen("details", page, schema, sprache);
  } else {
    /* Frueher schwieg das Skript hier — `details` fehlte, ohne dass es auffiel
       (EN am 08.12.). */
    console.warn("  ! details uebersprungen — keine Verbindung in der Liste.");
  }

  /*
    Filter: der Knopf steckt in der Maske und ist nur sichtbar, wenn sie offen
    ist. Auf dem Telefon klappt sie nach der Suche zu — deshalb hier zuerst
    aufweiten (Tipp auf die Suchkarte).
  */
  const aufweiten = page.locator("form[data-search-form]").first();
  if (await aufweiten.isVisible({ timeout: 1500 }).catch(() => false)) {
    await aufweiten.click({ position: { x: 40, y: 20 } }).catch(() => {});
    await page.waitForTimeout(900);
  }
  const filter = page.locator('button[aria-label*="ilter" i], button[aria-label*="iltri" i]').first();
  if (await filter.isVisible({ timeout: 2500 }).catch(() => false)) {
    await filter.click();
    await page.waitForTimeout(2500);
    await aufnehmen("filter", page, schema, sprache);
  }

  await ctx.close();
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  /*
    Browser-Binary explizit, wenn gesetzt: `npx playwright install` will hier
    ein anderes Build laden (Headless-Shell 1248 fehlt), das vorhandene 1252
    liegt aber unter ~/.cache/ms-playwright und laeuft.
  */
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  for (const sprache of SPRACHEN) {
    for (const schema of SCHEMATA) {
      try {
        await lauf(browser, sprache, schema);
      } catch (fehler) {
        console.error(`  FEHLER ${sprache}/${schema}:`, fehler.message);
      }
    }
  }
  await browser.close();
  console.log("\nFERTIG");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
