#!/usr/bin/env node
/**
 * Screenshots der Landing Page aufnehmen — je Sprache und je Farbschema.
 *
 * Ergebnis: `public/landing/raw/<ansicht>-<schema>-<sprache>.png`
 *   schema:   light | dark
 *   sprache:  de | it | en
 *
 * Fuenfzehn Ansichten, in Dreiergruppen (die Reihenfolge auf der Landing Page
 * ist dieselbe):
 *   Suchen       karte · suche · schnellwahl
 *   Haltestelle  umkreis · abfahrten · verlauf
 *   Verbindung   verbindungen · details · filter
 *   Unterwegs    fahrbegleiter · begleiter-karte · fahrzeuge
 *   Danach       tarife · meldungen · fahrtenbuch
 *
 * Aufruf (Dev-Server muss laufen, Standardport 3200):
 *   BASE=http://127.0.0.1:3000 node scripts/capture-landing-v2.mjs
 *   SPRACHEN=de BASE=http://127.0.0.1:3000 node scripts/capture-landing-v2.mjs
 *
 * Warum je Sprache: die Landing Page zeigt die Screenshots in der Sprache des
 * Abschnitts. Mit deutschen Bildern auf `/it/landing` stand die halbe Oberfläche
 * auf Deutsch (gemeldet 31.10.).
 *
 * Zwei Durchgänge je Sprache und Schema: der erste ohne Standort (Karte, Suche,
 * Abfahrten, Verbindungen, Begleiter, Fahrtenbuch), der zweite MIT Standort
 * (`umkreis` und `schnellwahl` brauchen „In der Nähe" bzw. den eigenen Punkt).
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3200";
const OUT = "public/landing/raw";
const VIEWPORT = { width: 390, height: 844 };
const SPRACHEN = (process.env.SPRACHEN ?? "de,it,en").split(",");
const SCHEMATA = (process.env.SCHEMATA ?? "light,dark").split(",");

/* Pfad der Auskunft je Sprache — muss zu `APP_PATH` in `src/i18n/config.ts` passen. */
const APP = { de: "/de/fahrplan", it: "/it/orari", en: "/en/timetable" };

/** Eigener Standort: Bahnhof Bozen. */
const GEO = { latitude: 46.496637, longitude: 11.358386, accuracy: 25 };

/* Woerter, mit denen die Skripte die Felder fuellen. */
/*
  `halt` ist nicht `start`: fuer die Abfahrten braucht es eine Haltestelle mit
  echten Abfahrten, und "Bozen" ist als Eingabe zu mehrdeutig — der erste
  Vorschlag trifft nicht zuverlaessig den Bahnhof (gemessen 05.11.: die
  Aufnahme landete auf der Startansicht, weil der Bahnsteig nicht offen war).

  `start`/`ziel` sind bewusst eine Fahrt mit Umstiegen (Wunsch 25.12.):
  Bahnhof Mals → Bahnhof Innichen plant EFA mit drei Etappen — Zug ueber Meran
  nach Franzensfeste, dort umsteigen, Zug durchs Pustertal nach Innichen, also
  zwei Umstiege in Meran und Franzensfeste. Genau das soll
  `verbindungen`/`details` zeigen; mit Bozen → Brixen stand dort eine einzige
  durchgehende Zugfahrt ohne Umstieg.

  Warum nicht eine Etappe mehr (z. B. ab Melag)? Die Linienkette der
  Trefferzeile ist scrollbar; bei vier Etappen stand das letzte Band im Bild
  angeschnitten („R 1715…"). Drei Etappen passen in die Zeile.

  Beide Namen sind eindeutig: „Bahnhof Innichen" trifft nicht den Nachbarhalt
  „Bahnhof Innichen Nord" (den gibt es nicht) und „Bahnhof Mals" nicht die
  gleichnamigen Strassenhalte.
*/
const WOERTER = {
  de: {
    start: { q: "Bahnhof Mals", name: "Bahnhof Mals" },
    /* Die Vorschlagsliste zeigt echte Halte aus dem Schnalstal (Vernagt,
       Kurzras, Karthaus …) — „Melag" allein liefert in der App nur einen
       Treffer, das waere ein zu leeres Bild. */
    suche: "Schnals",
    /* Dieselbe Haltestelle traegt die Abfahrten: „Bahnhof Meran" hat echte
       Abfahrten und einen vollen Bahnhofsknoten auf der Karte. „Bahnhof Mals"
       war zu klein — im Bild standen zwei Zeilen ueber einer leeren Karte. */
    halt: { q: "Bahnhof Meran", name: "Bahnhof Meran" },
    ziel: { q: "Bahnhof Innichen", name: "Bahnhof Innichen" },
    meldungen: "Meldungen",
  },
  /*
    Italienisch heisst die Haltestelle in EFA "Stazione di Merano" (nicht
    "Stazione Merano") — die API liefert bei der kuerzeren Form keinen Treffer,
    deshalb blieb abfahrten-it bisher leer.
  */
  it: {
    start: { q: "Stazione di Malles", name: "Stazione di Malles" },
    suche: "Senales",
    halt: { q: "Stazione di Merano", name: "Stazione di Merano" },
    ziel: { q: "Stazione di San Candido", name: "Stazione di San Candido" },
    meldungen: "Avvisi",
  },
  /*
    EN sucht englisch, die Haltestellen heissen in EFA aber italienisch.
    `q` und `name` sind deshalb getrennt: "Bressanone station" trifft die
    Haltestelle "Stazione di Bressanone" erst an dritter Stelle (vorher stand
    hier "Brixen station", das gar keinen Bahnhof liefert — siehe
    `waehleVorschlag`).
  */
  en: {
    start: { q: "Bahnhof Mals", name: "Bahnhof Mals" },
    suche: "Senales",
    halt: { q: "Meran station", name: "Stazione di Merano" },
    ziel: { q: "Bahnhof Innichen", name: "Bahnhof Innichen" },
    meldungen: "Alerts",
  },
};

/**
 * Favoriten, die vor dem Laden in `fahrplan:favorites` liegen.
 *
 * Echte Treffer aus `/api/stops`, damit Ring und Suchkarte etwas zu zeigen
 * haben: der Ring zeigt nur Favoriten (`buildRingNodes`), hoechstens fuenf.
 * Bewusst gemischt — Bahnhof, Haltestelle, Adresse, Strasse und ein Dorf im
 * Vinschgau: Favoriten koennen seit dem 17.12. alles sein, was die Suche
 * findet, und die Kugeln tragen je Art ein eigenes Symbol.
 *
 * Fuer EN liefert EFA gemischt deutsch/italienische Namen — deshalb steht dort
 * dieselbe italienische Liste wie bei IT, passend zur Suche.
 */
const FAVORITEN = {
  de: [
    { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", kind: "stop", modes: "0,5,6,7,17", coords: "11.358386,46.496637" },
    { id: "66002084", name: "Waltherplatz", place: "Bozen", kind: "stop", modes: "5", coords: "11.354139,46.497877" },
    {
      id: "streetID:50:13:22021008:-1:Italienallee:Bozen:Italienallee::Italienallee:39100:ANY:DIVA_SINGLEHOUSE:679557:347690:APBV:APB:0",
      name: "Bozen, Italienallee 13",
      place: "Bozen",
      kind: "address",
      coords: "11.340108,46.500415",
    },
    {
      id: "streetID:24::22021008:-1:Laubengasse:Bozen:Laubengasse::Laubengasse: 39100:ANY:DIVA_STREET:680707:347740:APBV:APB:0",
      name: "Laubengasse",
      place: "Bozen",
      kind: "street",
      coords: "11.355063,46.499658",
    },
    { id: "66000026", name: "Melag", place: "Graun im Vinschgau", kind: "stop", modes: "6", coords: "10.655605,46.836798" },
  ],
  it: [
    { id: "66000468", name: "Stazione di Bolzano", place: "Bolzano", kind: "stop", modes: "0,5,6,7,17", coords: "11.358386,46.496637" },
    { id: "66002084", name: "Piazza Walther", place: "Bolzano", kind: "stop", modes: "5", coords: "11.354139,46.497877" },
    {
      id: "streetID:55:1:22021008:-1:Piazza Domenicani:Bolzano:Piazza Domenicani::Piazza Domenicani:39100:ANY:DIVA_SINGLEHOUSE:680520:347958:APBV:APB:0",
      name: "Bolzano, Piazza Domenicani 1",
      place: "Bolzano",
      kind: "address",
      coords: "11.352544,46.497748",
    },
    {
      id: "streetID:24::22021008:-1:Via dei Portici:Bolzano:Via dei Portici::Via dei Portici: 39100:ANY:DIVA_STREET:680707:347740:APBV:APB:0",
      name: "Via dei Portici",
      place: "Bolzano",
      kind: "street",
      coords: "11.355063,46.499658",
    },
    { id: "66000026", name: "Melago", place: "Curon Venosta", kind: "stop", modes: "6", coords: "10.655605,46.836798" },
  ],
};
FAVORITEN.en = FAVORITEN.it;

/** "YYYY-MM-DD" in Europe/Rome, `tage` zurueck. */
function tagVor(tage) {
  const teile = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(Date.now() - tage * 86_400_000));
  const wert = Object.fromEntries(teile.map((teil) => [teil.type, teil.value]));
  return `${wert.year}-${wert.month}-${wert.day}`;
}

/**
 * Fahrtenbuch fuers Bild: `fahrplan:journey`.
 *
 * Erfundene, aber plausible Fahrten — der Screenshot zeigt, was die App mit
 * echten Daten anzeigt (Bilanz, Tage in Folge, Abzeichen). Die Unterschrift
 * behauptet deshalb nichts ueber diese konkreten Fahrten.
 */
function fahrtenbuch() {
  const heute = tagVor(0);
  const eintraege = [
    { id: "seed-1", day: heute, origin: "Bozen, Bahnhof", destination: "Meran, Bahnhof", lines: ["201"], kinds: ["bus"], rides: 1 },
    { id: "seed-2", day: tagVor(1), origin: "Meran, Bahnhof", destination: "Bozen, Bahnhof", lines: ["201"], kinds: ["bus"], rides: 1 },
    { id: "seed-3", day: tagVor(2), origin: "Bozen, Bahnhof", destination: "Brixen, Bahnhof", lines: ["R"], kinds: ["train"], rides: 1 },
    { id: "seed-4", day: tagVor(2), origin: "Brixen, Bahnhof", destination: "Bozen, Bahnhof", lines: ["R"], kinds: ["train"], rides: 1 },
    { id: "seed-5", day: tagVor(4), origin: "Bozen, Waltherplatz", destination: "Leifers, Bahnhof", lines: ["10A", "120"], kinds: ["bus"], rides: 2 },
    { id: "seed-6", day: tagVor(5), origin: "Bozen, Bahnhof", destination: "Meran, Bahnhof", lines: ["201"], kinds: ["bus"], rides: 1 },
  ].map((eintrag, index) => ({
    ...eintrag,
    completedAt: Date.now() - (index * 3600_000 + 900_000),
  }));
  const tage = [...new Set(eintraege.map((eintrag) => eintrag.day))].sort();
  return {
    version: 1,
    totalTrips: 24,
    entries: eintraege,
    days: tage,
    lines: ["201", "R", "120", "10A", "202"],
    kinds: ["bus", "train"],
    hasTransfer: true,
    badges: ["trips", "lines", "streak", "train", "bus", "transfer"],
    lastUnlocked: null,
  };
}

/**
 * Blendet Karten-Bedienelemente und Dev-Overlays aus.
 *
 * Wird vor JEDEM Bild gesetzt, nicht nur einmal: nach `page.goto` ist ein
 * frueh injiziertes `addStyleTag` weg, und dann standen Kompass, Massstab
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
      /*
        Seit dem dritten Kartenmodus (22.12.) traegt der Knopf je Modus eine
        andere Beschriftung. Der Testid ist stabil, die Labels sind es nicht.
      */
      [data-testid="map-view-mode"] { display: none !important; }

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
 * Favoriten und Fahrtenbuch vor dem ersten Laden setzen.
 *
 * `localStorage` liegt im Kontext und ueberlebt jedes `goto`; geschrieben wird
 * nur, wenn noch nichts da ist, damit ein spaeter gesetzter Wert (z. B. der
 * Suchmodus) nicht bei jedem Laden ueberschrieben wird.
 */
async function seeden(context, sprache) {
  const favoriten = JSON.stringify(FAVORITEN[sprache]);
  const buch = JSON.stringify(fahrtenbuch());
  await context.addInitScript(
    ([favoritenJson, buchJson]) => {
      try {
        if (!window.localStorage.getItem("fahrplan:favorites")) {
          window.localStorage.setItem("fahrplan:favorites", favoritenJson);
        }
        if (!window.localStorage.getItem("fahrplan:journey")) {
          window.localStorage.setItem("fahrplan:journey", buchJson);
        }
      } catch {
        /* privater Modus — dann bleiben die Bilder eben ohne Favoriten. */
      }
    },
    [favoriten, buch],
  );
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
/**
 * Sichtbare Blaetter als Text.
 *
 * Die App haelt geschlossene Blaetter im DOM (Austrittsanimation), und je nach
 * Zustand liegen mehrere uebereinander (Suchmaske, Ergebnisse, Detail). Ein
 * einzelnes `.last()` traf deshalb schon ein leeres oder verdecktes Blatt —
 * daran sind die Pruefungen am 22.12. gescheitert.
 */
async function sichtbareBlaetter(page) {
  const blaetter = page.locator(".fp-sheet");
  const anzahl = await blaetter.count().catch(() => 0);
  const texte = [];
  for (let i = 0; i < anzahl; i += 1) {
    const blatt = blaetter.nth(i);
    if (await blatt.isVisible().catch(() => false)) {
      texte.push(await blatt.innerText().catch(() => ""));
    }
  }
  return texte;
}

async function zeigeNurWenn(page, name, muster, verboten = []) {
  /*
    Bewusst die Blätter, nicht `body`: im Body stehen Kopfzeile, Meldungs-Badge
    und Banner — deren Uhrzeiten bestehen ein Muster wie `\d{1,2}:\d{2}` auch
    dann, wenn gar kein Blatt offen ist. Genau daran ist die erste Fassung
    dieser Pruefung gescheitert (05.11.: `abfahrten` zeigte weiter die
    Startansicht und galt als "ok").
  */
  const texte = await sichtbareBlaetter(page);
  if (texte.length === 0) texte.push(await page.locator("body").innerText().catch(() => ""));
  const alle = texte.join("\n");
  const fehlt = muster.filter((r) => !r.test(alle));
  const da = verboten.filter((r) => r.test(alle));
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
 * Warten, bis die Verbindungsliste wirklich steht.
 *
 * Am 22.12. war die Liste nach 4 s noch am Rechnen („prüft Verspätungen …"):
 * die Aufnahme zeigte das Abfahrtsblatt von vorher, die Pruefung hielt es fuer
 * das Detail, und `tarife` fielen aus. Die Trefferzeilen tragen einen eigenen
 * Testid (`connection-row`) — verlaesslicher als Uhrzeiten im Text, die im
 * Screenreader-Text in Einzelteilen stehen („19:32 | Abfahrt 19:32 | 30 min").
 */
async function warteAufVerbindungen(page, ms = 45_000) {
  /*
    Zaehlen statt `waitFor`: `waitFor` haengt an genau dem Element, das beim
    Aufruf gefunden wurde — und geschlossene Blaetter bleiben mit ihren
    Trefferzeilen im DOM (gemessen 22.12.: 30 s gewartet, obwohl die Liste
    laengst stand). `:visible` schliesst die verdeckten aus.

    Kein Text-Ersatzmass mehr: „drei Uhrzeiten und kein ,prüft'" galt auch fuer
    das Abfahrtsblatt, das nach der Startwahl offen liegt. Dann klickte das
    Skript eine Abfahrtszeile an, und `details` zeigte den Fahrzeugverlauf
    (gesehen 22.12. im dunklen Lauf).
  */
  const ende = Date.now() + ms;
  let zuletzt = "";
  while (Date.now() < ende) {
    const sichtbar = await page.locator('[data-testid="connection-row"]:visible').count().catch(() => 0);
    if (sichtbar >= 2) {
      await page.waitForTimeout(1500);
      return true;
    }
    zuletzt = (await sichtbareBlaetter(page)).join(" | ").replace(/\n/g, " ");
    await page.waitForTimeout(600);
  }
  console.warn(`  ! Verbindungsliste blieb im Ladezustand: ${zuletzt.slice(0, 160)}`);
  return false;
}

/**
 * Auf die Vorschlagsliste warten.
 *
 * Seit dem Umbau vom 22.12. erscheint sie erst nach eigener Eingabe und ab drei
 * Zeichen — und EFA braucht dafuer je nach Last bis zu vier Sekunden. Ein festes
 * `waitForTimeout(2500)` war zu kurz: die Aufnahme `suche` fiel im dunklen Lauf
 * aus, obwohl die Antwort 3,7 s spaeter eintraf.
 */
async function warteVorschlaege(page, ms = 12_000) {
  const option = page.locator('[role="option"]:visible').first();
  return option.waitFor({ state: "visible", timeout: ms }).then(() => true).catch(() => false);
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
 * Gesucht wird ueber den Namen, nicht ueber den Index: die Liste baut sich nach
 * jedem Zeichen neu auf, ein gemerkter Index traf die Nachbarzeile (gemessen
 * 22.12.: „Bahnhof Bozen Kaiserau" statt „Bahnhof Bozen").
 *
 * Erfolg heisst: die Liste ist ZU. Der Feldwert taugt nicht als Beweis — `fill`
 * hat ihn schon gesetzt, auch wenn der Klick daneben ging.
 */
async function waehleVorschlag(page, feld, erwartet) {
  if (!(await warteVorschlaege(page))) {
    console.warn(`  ! keine Vorschlaege zu "${erwartet}" — EFA antwortet nicht.`);
    return false;
  }
  const optionen = page.locator('[role="option"]:visible');
  const treffer = page
    .getByRole("option", { name: new RegExp(erwartet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) })
    .first();

  for (let versuch = 1; versuch <= 2; versuch += 1) {
    const ziel = (await treffer.isVisible({ timeout: 1500 }).catch(() => false)) ? treffer : optionen.first();
    await ziel.click().catch(() => {});
    await page.waitForTimeout(2500);
    if ((await optionen.count().catch(() => 0)) === 0) return true;
    console.warn(`  ! Auswahl "${erwartet}" nicht angenommen (Versuch ${versuch}).`);
    await page.waitForTimeout(600);
  }
  await feld.press("Escape").catch(() => {});
  return false;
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

/**
 * Suchkarte zuklappen, ohne das Blatt zu verschieben.
 *
 * Ein Tipp ins Blatt loest `onSheetTouch` aus (`collapseSearchCard`). Damit
 * steht in `details`/`begleiter-karte` die Karte hoeher im Bild — vorher lag
 * die ausgeklappte Maske ueber einem Drittel davon (gesehen 22.12.).
 */
async function suchkarteZuklappen(page) {
  const titel = page.locator(".fp-sheet [data-dialog-focus], .fp-sheet h1").last();
  if (!(await titel.isVisible({ timeout: 1200 }).catch(() => false))) return;
  await titel.click({ position: { x: 6, y: 6 } }).catch(() => {});
  await page.waitForTimeout(800);
}

/**
 * Blatt ganz aufziehen (`peek` → `full`).
 *
 * Ein Tipp auf die Kopfzeile hebt es NICHT an — `onSheetTouch` klappt nur die
 * Suchkarte zusammen. Deshalb wirklich am Griff ziehen (gemessen 22.12.).
 */
async function blattAufziehen(page) {
  const griff = page.locator('[data-testid="drag-sheet"]').last();
  const box = await griff.boundingBox().catch(() => null);
  if (!box) return false;
  await page.mouse.move(box.x + box.width / 2, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, 120, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(1400);
  return true;
}

/** Einstellungen oeffnen (Zahnrad in der Kopfzeile). */
async function einstellungenOeffnen(page) {
  const knopf = page.getByRole("button", { name: /Einstellungen|Impostazioni|Settings/i }).first();
  if (!(await knopf.isVisible({ timeout: 3000 }).catch(() => false))) return false;
  await knopf.click().catch(() => {});
  await page.waitForTimeout(1200);
  return true;
}

/**
 * Erster Durchgang: alles, was ohne Standort funktioniert.
 */
async function laufApp(browser, sprache, schema) {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    colorScheme: schema,
    locale: sprache === "de" ? "de-DE" : sprache === "it" ? "it-IT" : "en-GB",
  });
  await seeden(ctx, sprache);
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

  console.log(`\n=== ${sprache} / ${schema} / App ===`);

  /* --- Karte + Suche: Startansicht (mit den Favoriten-Kugeln) --- */
  await oeffne(page, app, 6000);
  await aufnehmen("karte", page, schema, sprache);

  const from = page.getByRole("combobox").first();
  await from.click();
  await page.waitForTimeout(400);
  await from.fill(w.suche);
  await warteVorschlaege(page);
  /*
    Screenshot erst MIT Vorschlagsliste (so heisst die Ansicht "Suche mit
    Vorschlaegen"), danach die Haltestelle fuer die Abfahrten waehlen.

    Frueher stand hier Escape, um die Liste zu schliessen — seit dem
    Suchblatt-Umbau schliesst Escape das ganze Blatt, danach war das Feld weg
    und die Haltestelle wurde nie geoeffnet (gemessen 05.11.: `abfahrten` und
    `verlauf` zeigten die Startansicht).

    Geprueft wird an den Vorschlaegen selbst: seit dem 22.12. erscheint die
    Liste erst nach eigener Eingabe und ab drei Zeichen, ein Textmuster im
    Blatt waere dafuer der falsche Griff.
  */
  if ((await page.locator('[role="option"]:visible').count()) >= 2) {
    await aufnehmen("suche", page, schema, sprache);
  } else {
    console.warn("  ! suche uebersprungen — keine Vorschlagsliste sichtbar.");
  }
  await from.fill(w.halt.q);
  await warteVorschlaege(page);
  if (!(await waehleVorschlag(page, from, w.halt.name))) {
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
    /* Ganz aufziehen: bei `peek` standen unter „4 Meldungen" nur anderthalb
       Abfahrten im Bild, und die Suchkarte darueber blieb ausgeklappt. Beim
       Ziehen klappt sie zu (`onSheetTouch`). */
    await blattAufziehen(page);
    await aufnehmen("abfahrten", page, schema, sprache);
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

  /* --- Verbindungssuche --- */
  await oeffne(page, app, 4000);
  const f2 = page.getByRole("combobox").first();
  await f2.click();
  await f2.fill(w.start.q);
  await warteVorschlaege(page);
  await waehleVorschlag(page, f2, w.start.name);
  const t2 = page.getByRole("combobox").nth(1);
  await t2.click();
  await t2.fill(w.ziel.q);
  await warteVorschlaege(page);
  await waehleVorschlag(page, t2, w.ziel.name);
  /* Ohne dieses Warten stand das Abfahrtsblatt von vorher im Bild
     (gemessen 22.12.: „prüft Verspätungen …", 4 s reichten nicht). */
  if (!(await warteAufVerbindungen(page))) {
    /* Einmal nachfassen: die Auswahl des Ziels ging im dunklen Lauf still
       verloren, die Liste baute sich nie auf. */
    await t2.click().catch(() => {});
    await t2.fill(w.ziel.q).catch(() => {});
    if (await warteVorschlaege(page, 8000)) {
      await waehleVorschlag(page, t2, w.ziel.name);
      await warteAufVerbindungen(page);
    }
  }
  if (await page.locator('[data-testid="connection-row"]:visible').count()) {
    /* Wie in der App nach einer Suche: Maske zu, Liste auf. Bei `peek` standen
       zwei Treffer im Bild, waehrend die ausgeklappte Maske ein Drittel
       einnahm. */
    await blattAufziehen(page);
    await aufnehmen("verbindungen", page, schema, sprache);
  } else {
    console.warn("  ! verbindungen nicht aufgenommen — Liste blieb im Ladezustand.");
  }

  /* --- Verbindungsdetail: erste Trefferzeile --- */
  /*
    Gezielt die Trefferzeile (`connection-row`), nicht „erster Knopf mit
    Uhrzeit": im offenen Abfahrtsblatt gibt es davon viele, und der Klick
    landete im Fahrzeugverlauf (gemessen 22.12.).
  */
  const treffer = page.locator('[data-testid="connection-row"]:visible');
  let imDetail = false;
  if ((await treffer.count()) > 0) {
    await treffer.first().click();
    await page.waitForTimeout(5000);
    /*
      Ein Detail erkennt man am Zeitraum in der Kopfzeile („20:02 – 20:32")
      — nicht an „Steig". Das steht auch in jeder Abfahrtszeile und im
      Fahrzeugverlauf; genau daran ist die Pruefung am 22.12. gescheitert.
    */
    imDetail = await zeigeNurWenn(page, "details", [
      /\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}/,
      /Gleis|Steig|Binario|Platform|Umstieg|Cambio|Change/i,
    ]);
    if (imDetail) await aufnehmen("details", page, schema, sprache);
  } else {
    /* Frueher schwieg das Skript hier — `details` fehlte, ohne dass es auffiel
       (EN am 08.12.). */
    console.warn("  ! details uebersprungen — keine Verbindung in der Liste.");
  }

  /*
    --- Fahrpreise im Vergleich ---

    Der Knopf sitzt im Detailkopf (`fare.openSheet`, „Fahrpreise ansehen: …").
    Die Landing Page verspricht den Vergleich in `landing.f9`, im Slider stand
    er bis 22.12. nirgends.
  */
  if (imDetail) {
    await suchkarteZuklappen(page);
    /*
      Die Preise kommen aus einer eigenen Abfrage und treffen spaeter ein als
      das Detail — bis zu ~10 s warten, bevor das Bild ohne Preis entsteht
      (gemessen 22.12.: erster Lauf hatte den Knopf, zweiter nicht).
    */
    let preise = null;
    for (let i = 0; i < 6; i += 1) {
      const kandidat = page
        .locator('button[aria-label*="Fahrpreise" i], button[aria-label*="Prezzi" i], button[aria-label*="fares" i]')
        .first();
      if (await kandidat.isVisible({ timeout: 1200 }).catch(() => false)) {
        preise = kandidat;
        break;
      }
      await page.waitForTimeout(1800);
    }
    if (preise) {
      await preise.click().catch(() => {});
      await page.waitForTimeout(2500);
      if (
        await zeigeNurWenn(page, "tarife", [/Fahrpreis|Preis|Tarif|Prezzi|Prezzo|Fares|Fare/i])
      ) {
        await aufnehmen("tarife", page, schema, sprache);
      }
      await zurueck(page);
      await page.waitForTimeout(900);
    } else {
      console.warn("  ! tarife uebersprungen — kein Preis-Knopf im Detail.");
    }
  }

  /*
    --- Fahrtbegleiter ---

    Echte Fahrt: Symbol neben „Teilen" im Detailkopf. Damit haengt das Bild an
    einer Verbindung, die noch nicht begonnen hat — genau der Zustand, den die
    Unterschrift zeigt. Ist die Fahrt schon im Gang, zeigt die Ansicht das
    auch, dann faellt es nur am Text auf, nicht am Bild.
  */
  if (imDetail) {
    const begleiter = page.locator('[data-testid="detail-companion"]').first();
    if (await begleiter.isVisible({ timeout: 2000 }).catch(() => false)) {
      await begleiter.click().catch(() => {});
      await page.waitForTimeout(3500);
      if (
        await zeigeNurWenn(page, "fahrbegleiter", [
          /Fahrtbegleiter|Accompagnatore di viaggio|Trip companion/i,
        ])
      ) {
        await aufnehmen("fahrbegleiter", page, schema, sprache);
        /* Karte nach vorn: mobil geht das Blatt auf `peek`, die Karte
           uebernimmt das Bild. */
        const karte = page
          .getByRole("button", { name: /Auf der Karte zeigen|Mostra sulla mappa|Show on map/i })
          .first();
        if (await karte.isVisible({ timeout: 2500 }).catch(() => false)) {
          await karte.click().catch(() => {});
          await page.waitForTimeout(4500);
          await aufnehmen("begleiter-karte", page, schema, sprache);
        } else {
          console.warn("  ! begleiter-karte uebersprungen — Karten-Knopf fehlt.");
        }
      }
    } else {
      console.warn("  ! fahrbegleiter uebersprungen — Begleiter-Knopf nicht gefunden.");
    }
  }

  /*
    Filter: der Knopf steckt in der Maske und ist nur sichtbar, wenn sie offen
    ist. Auf dem Telefon klappt sie nach der Suche zu — deshalb hier zuerst
    aufweiten (Tipp auf die Suchkarte).
  */
  await oeffne(page, app, 4000);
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
    await zurueck(page);
  } else {
    console.warn("  ! filter uebersprungen — Filter-Knopf nicht sichtbar.");
  }

  /* --- Meldungen --- */
  const meld = page.locator("header button").filter({ hasText: new RegExp(w.meldungen, "i") }).first();
  if (await meld.isVisible({ timeout: 2000 }).catch(() => false)) {
    await meld.click();
    await page.waitForTimeout(3000);
    await aufnehmen("meldungen", page, schema, sprache);
    await meld.click();
    await page.waitForTimeout(800);
  } else {
    console.warn("  ! meldungen uebersprungen — Meldungs-Knopf nicht gefunden.");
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
  if (await einstellungenOeffnen(page)) {
    /*
      Zwei Stufen seit dem Menue-Umbau: erst der Eintrag „Fahrzeuge", dann die
      Wahl „Anzeigen" (`menuitemradio`). Vorher war es ein einziger
      `menuitemcheckbox` — den gibt es nicht mehr (gemessen 22.12.).
    */
    const fahrzeuge = page.getByRole("menuitem", { name: /Fahrzeuge|Mezzi|Veicoli|Vehicles/i }).first();
    if (await fahrzeuge.isVisible({ timeout: 2500 }).catch(() => false)) {
      await fahrzeuge.click().catch(() => {});
      await page.waitForTimeout(800);
      const anzeigen = page
        .getByRole("menuitemradio", { name: /Anzeigen|Mostra|Show/i })
        .first();
      if (await anzeigen.isVisible({ timeout: 2000 }).catch(() => false)) {
        const an = await anzeigen.getAttribute("aria-checked");
        if (an !== "true") await anzeigen.click().catch(() => {});
      }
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

  /*
    --- Fahrtenbuch ---

    Bilanz, Tage in Folge und Abzeichen aus `fahrplan:journey` (oben geseedet).
    Aufnahme erst, wenn wirklich Einträge da sind — sonst zeigt das Bild den
    leeren Zustand, und die Unterschrift waere falsch.
  */
  if (await einstellungenOeffnen(page)) {
    const buch = page
      .getByRole("menuitem", { name: /Fahrtenbuch|Diario di viaggio|Journey log/i })
      .first();
    if (await buch.isVisible({ timeout: 2500 }).catch(() => false)) {
      await buch.click().catch(() => {});
      await page.waitForTimeout(2000);
      const hatBilanz = await page
        .locator('[data-testid="journey-stat-trips"]')
        .first()
        .isVisible({ timeout: 2500 })
        .catch(() => false);
      if (hatBilanz) {
        await aufnehmen("fahrtenbuch", page, schema, sprache);
      } else {
        console.warn("  ! fahrtenbuch uebersprungen — kein Fahrtenbuch-Eintrag im Speicher.");
      }
    } else {
      await page.keyboard.press("Escape").catch(() => {});
      console.warn("  ! fahrtenbuch uebersprungen — Menuepunkt nicht gefunden.");
    }
  }

  await ctx.close();
}

/**
 * Zweiter Durchgang: Ansichten, die einen Standort brauchen.
 *
 *   `umkreis`     „In der Nähe" beim Start (mehrere Halte mit Abfahrten)
 *   `schnellwahl` der Ring mit den Favoriten rund um den eigenen Punkt
 */
async function laufKarte(browser, sprache, schema) {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    colorScheme: schema,
    locale: sprache === "de" ? "de-DE" : sprache === "it" ? "it-IT" : "en-GB",
    permissions: ["geolocation"],
    geolocation: GEO,
  });
  await seeden(ctx, sprache);
  const page = await ctx.newPage();
  const app = `${BASE}${APP[sprache]}?nobanner=1`;

  console.log(`\n=== ${sprache} / ${schema} / Karte ===`);

  /* --- In der Nähe: Blatt mit den Abfahrten rundherum --- */
  await oeffne(page, app, 7000);
  /*
    Bewusst `peek`: die Karte mit dem eigenen Punkt bleibt sichtbar, darunter
    steht „In der Nähe" mit Entfernung und der ersten Haltestelle. Aufgezogen
    waere es eine reine Liste — die gibt es mit `abfahrten` schon.
  */
  if (
    await zeigeNurWenn(page, "umkreis", [
      /In der Nähe|Nelle vicinanze|Nearby/i,
      /\d{1,2}:\d{2}|\bmin\b/i,
    ])
  ) {
    await aufnehmen("umkreis", page, schema, sprache);
  }

  /*
    --- Schnellwahl (Ring) ---

    Der Modus liegt in `fahrplan:search-mode` und wird beim Laden gelesen
    (`SEARCH_MODE_BOOT_SCRIPT`). Das „In der Nähe"-Blatt beim Start wird dafuer
    abgeschaltet, sonst liegt es ueber dem Ring.
  */
  await page.evaluate(() => {
    window.localStorage.setItem("fahrplan:search-mode", "ring");
    window.localStorage.setItem("fahrplan:nearby-on-start", "0");
  });
  await oeffne(page, app, 6000);
  /* Der Ring traegt keinen sichtbaren Titel (`ring.title` steht nur im
     aria-label) — geprueft wird deshalb am Testid, nicht am Text. */
  const ring = page.locator('[data-testid="ring-search"]').first();
  if (await ring.isVisible({ timeout: 5000 }).catch(() => false)) {
    await aufnehmen("schnellwahl", page, schema, sprache);
  } else {
    console.warn("  ! schnellwahl uebersprungen — Ring nicht sichtbar.");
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
        await laufApp(browser, sprache, schema);
      } catch (fehler) {
        console.error(`  FEHLER ${sprache}/${schema}/App:`, fehler.message);
      }
      try {
        await laufKarte(browser, sprache, schema);
      } catch (fehler) {
        console.error(`  FEHLER ${sprache}/${schema}/Karte:`, fehler.message);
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
