/**
 * Adresse der Fahrplanauskunft.
 *
 * Seit dem 30.10. ist `/<locale>` die Landing Page; die App liegt unter
 * `/<locale>/fahrplan` (`/de/fahrplan`, `/it/orari`, `/en/timetable`). Die
 * alten Specs gingen auf "/" bzw. "/de" und landeten damit auf der Landing
 * Page — dort gibt es keine Karte und keine Suchmaske.
 *
 * Deutsch, weil die Specs deutsche Labels und Rollennamen pruefen.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import type { ConnectionsResult } from "../../src/domain/connection";

export const APP_PATH = "/de/fahrplan";

/** `appUrl("?stop=…")` — Query bleibt an der Auskunft. */
export function appUrl(query = ""): string {
  return `${APP_PATH}${query}`;
}

/**
 * Haltestellen-Vorschlaege fuer die Suchfelder — aus der Fixture, nicht von EFA.
 *
 * Die Specs tippen einen Ort und klicken den ersten Vorschlag. Mit dem echten
 * EFA-Server hing das an der Antwortzeit: unter Last kam `[role=option]` nicht
 * rechtzeitig, und `a11y.spec` („Ergebnisse und Detail"),
 * `focus-nach-ziel-entfernen` und `desktop-layout` liefen in den Timeout
 * (gemessen 22.12.). `AGENTS.md` verlangt Fixtures statt EFA — hier ist es
 * eingeloest. Die *Suche* selbst bleibt live: die Tests wollen ja eine echte
 * Verbindung und echte Preise.
 *
 * Die Namen sind stabil und werden in den Specs als Text verwendet; die
 * Felder entsprechen `domain/stop.ts` (`/api/stops` liefert genau diese Form).
 */
export const HALT_FIXTURES = [
  {
    id: "66000468",
    name: "Bahnhof Bozen",
    fullName: "Bozen, Bahnhof Bozen",
    place: "Bozen",
    coords: "11.358386,46.496637",
    modes: "0,6,7",
    kind: "stop",
    quality: 720,
  },
  {
    id: "66000210",
    name: "Bahnhof Meran",
    fullName: "Meran, Bahnhof Meran",
    place: "Meran",
    coords: "11.159000,46.671000",
    modes: "0,1,2,3,5,6,7",
    kind: "stop",
    quality: 700,
  },
  {
    id: "66000939",
    name: "G. Rossini-Straße 12",
    fullName: "Leifers, G. Rossini-Straße 12",
    place: "Leifers",
    coords: "11.300000,46.420000",
    modes: "0,6,7",
    kind: "address",
    quality: 500,
  },
] as const;

/**
 * Fängt die Vorschlagsliste der Suchfelder ab. Wie der Server: nur Treffer zum
 * Suchbegriff, damit „Meran" nicht den ersten Bozner Halt liefert.
 */
export async function mockStopSuggestions(page: Page): Promise<void> {
  await page.route("**/api/stops?*", async (route) => {
    const q = (new URL(route.request().url()).searchParams.get("q") ?? "").toLowerCase();
    const stops = HALT_FIXTURES.filter(
      (stop) =>
        stop.fullName.toLowerCase().includes(q) ||
        stop.name.toLowerCase().includes(q) ||
        stop.place.toLowerCase().includes(q),
    );
    await route.fulfill({ json: { stops } });
  });
}

/**
 * Wartet, bis die gemessene Box eines Elements zur Ruhe gekommen ist.
 *
 * `boundingBox()` liefert sofort einen Wert — auch mitten in einer Bewegung.
 * Die Kreise der Schnellwahl wandern aber nach der ersten Messung noch einmal
 * (die Hoehe der Beschriftung kommt dazu, der Ring wird neu zugeschnitten), und
 * ein Ziehen, das auf der alten Position beginnt, greift ins Leere: der Faden
 * startet nie. Gemessen 22.12.: „Ziehen auf das Plus" und „Faden schwingt"
 * fielen unter Last um, einzeln liefen sie durch.
 */
export async function warteAufStabileBox(locator: Locator): Promise<{
  x: number;
  y: number;
  width: number;
  height: number;
}> {
  const gleich = (
    a: { x: number; y: number; width: number; height: number } | null,
    b: { x: number; y: number; width: number; height: number } | null,
  ) =>
    Boolean(
      a &&
        b &&
        Math.abs(a.x - b.x) < 1 &&
        Math.abs(a.y - b.y) < 1 &&
        Math.abs(a.width - b.width) < 1 &&
        Math.abs(a.height - b.height) < 1,
    );

  let vorher = await locator.boundingBox();
  for (let versuch = 0; versuch < 30; versuch += 1) {
    await locator.page().waitForTimeout(80);
    const jetzt = await locator.boundingBox();
    if (gleich(vorher, jetzt)) return jetzt!;
    vorher = jetzt;
  }
  throw new Error("Element kommt nicht zur Ruhe — Layout schwingt dauerhaft");
}

/**
 * Meldungen oeffnen — mit derselben Wiederholung wie `oeffneEinstellungen`.
 *
 * Gleicher Mechanismus: der Knopf steht im Server-HTML, reagiert aber erst
 * nach der Hydration. Gemessen 22.12. fiel `back-navigation` („Schliessen ueber
 * das X") darueber um, waehrend ein anderes Projekt kompilierte.
 */
export async function oeffneMeldungen(page: Page): Promise<void> {
  const trigger = page.getByRole("button", { name: /Meldungen/ }).first();
  await trigger.click();
  const offen = await expect(trigger)
    .toHaveAttribute("aria-expanded", "true", { timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!offen) await trigger.click();
  // Der Knopf sagt selbst, ob der Klick angekommen ist — nicht das Sheet,
  // dessen Inhalt erst nach der Anfrage steht.
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("dialog", { name: "Meldungen" }).last()).toBeVisible();
}

/**
 * Halt in ein Suchfeld tippen und den ersten Vorschlag waehlen.
 *
 * Zwei Gruende fuer die Wiederholung, beide gemessen:
 *
 * 1. `fill()` direkt nach `goto` landet vor dem ersten React-Render. Dann
 *    steht der Text im DOM, aber nicht im Zustand — die Vorschlagsliste bleibt
 *    leer, und der folgende Klick wartet bis zum Test-Timeout (120 s,
 *    gemeldet 22.12. an `desktop-layout`).
 * 2. Unter Last braucht die Liste manchmal laenger als das Standard-Fenster.
 *
 * Deshalb: tippen, kurz warten; kommt nichts, Feld leeren und erneut tippen
 * (gleicher Text loest kein `change` aus). Erst dann klicken.
 */
export async function waehleHalt(page: Page, feld: "Start" | "Ziel", text: string): Promise<void> {
  const input = page.getByRole("combobox", { name: feld });
  const option = page.locator("[role=option]").first();

  const vorschlagDa = async (ms: number) =>
    option
      .waitFor({ state: "visible", timeout: ms })
      .then(() => true)
      .catch(() => false);

  await input.fill(text);
  if (!(await vorschlagDa(4_000))) {
    // Zweiter Versuch: leeren und neu tippen, damit `change` feuert.
    await input.fill("");
    await input.fill(text);
    if (!(await vorschlagDa(8_000))) {
      throw new Error(`Keine Vorschlaege fuer "${text}" in ${feld}`);
    }
  }
  await option.click();
}

/**
 * Einstellungen oeffnen — und den Klick wiederholen, wenn er verloren ging.
 *
 * Der Knopf steht schon im Server-HTML, `<button>` ist also sofort „sichtbar",
 * reagiert aber erst nach der Hydration. Laufen beide Projekte (Desktop und
 * Mobil) gleichzeitig, kompiliert der Dev-Server fuer das eine Projekt,
 * waehrend das andere schon tippt — der erste Tipp faellt dann ins Leere.
 * Gemessen 22.12.: `settings-sheet.spec` faellt im Parallelauf reproduzierbar
 * um, mit `--workers=1` laeuft derselbe Test in 9 s durch.
 *
 * Deshalb: kurz warten, und wenn das Sheet nicht aufgeht, genau einmal neu
 * tippen. Der abschliessende `toBeVisible` bleibt Pflicht — ohne Sheet
 * scheitert der Test weiterhin.
 *
 * Der Ausloeser wird ueber sein Merkmal angesprochen, nicht ueber seinen
 * Namen: sobald das Sheet offen ist, gibt es zwei Knoepfe mit „Einstellungen"
 * im Namen (der Ausloeser und das X „Einstellungen schliessen"). Der
 * Rollen-Locator traf dann beide und scheiterte an der Eindeutigkeit — im
 * Lauf vom 28.12. genau so passiert. Und der zweite Tipp prueft vorher
 * `aria-expanded`, damit er ein inzwischen offenes Sheet nicht wieder
 * zumacht.
 *
 * Rueckgabe ist das Sheet selbst: seit dem 25.12. ist es ein Dialog wie
 * Meldungen und Fahrtenbuch, kein Menue mehr. Aufrufer grenzen ihre
 * Zeilen-Abfragen darauf ein.
 */
export async function oeffneEinstellungen(page: Page): Promise<Locator> {
  const trigger = page.locator('[data-settings-trigger="true"]');
  const sheet = page.getByRole("dialog", { name: "Einstellungen" });
  await trigger.click();
  const offen = await sheet
    .waitFor({ state: "visible", timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!offen && (await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
  }
  await expect(sheet).toBeVisible();
  return sheet;
}

/**
 * Einstellungen schliessen. Eine Auswahl laesst das Sheet offen (nur das X
 * schliesst), deshalb brauchen Fluesse, die danach die Suchflaeche pruefen,
 * diesen Schritt.
 */
export async function schliesseEinstellungen(page: Page): Promise<void> {
  const sheet = page.getByRole("dialog", { name: "Einstellungen" });
  await sheet.getByRole("button", { name: "Einstellungen schließen" }).click();
  await expect(sheet).toHaveCount(0, { timeout: 5_000 });
}

/**
 * Antwort auf `/api/connections` fuer den Retry-Test.
 *
 * Bewusst handgeschrieben und klein: der Test prueft nur, dass nach „Erneut
 * versuchen“ eine Zeile erscheint. Die Form entspricht `ConnectionsResult`
 * (`domain/connection.ts`), die Werte stammen aus einer echten Suche
 * Bozen → Meran. Kein Weg ueber EFA, kein Server-Import im Spec.
 */
export const VERBINDUNGEN: ConnectionsResult = {
  origin: "Bozen, Bahnhof Bozen",
  destination: "Meran, Bahnhof Meran",
  warnings: [],
  session: null,
  connections: [
    {
      depart: "11:36",
      arrive: "12:15",
      duration: "00:39",
      interchange: 0,
      legs: [
        {
          line: "16135",
          product: "Regionalzug",
          symbol: "REG",
          code: "0",
          destination: "Meran",
          durationMin: 39,
          departure: {
            id: "66000468",
            name: "Bozen, Bahnhof Bozen",
            platform: "1A",
            planned: "11:35",
            realtime: "11:36",
            date: "2026-10-18",
            punctuality: { kind: "known", delayMin: 1 },
            coords: "680904.00,348147.00",
            cancelled: false,
            tariffZone: "apb:4001",
          },
          arrival: {
            id: "66000210",
            name: "Meran, Bahnhof Meran",
            platform: "1",
            planned: "12:15",
            realtime: "12:15",
            date: "2026-10-18",
            punctuality: { kind: "known", delayMin: 0 },
            coords: "664357.00,328902.00",
            cancelled: false,
            tariffZone: "apb:4513",
          },
          tripKey: "5",
          lineStateless: "apb:03200:S:H:26a",
          intermediateStops: [],
          modeType: "6",
        },
      ],
    },
  ],
};
