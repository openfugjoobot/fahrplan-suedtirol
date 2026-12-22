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

export const APP_PATH = "/de/fahrplan";

/** `appUrl("?stop=…")` — Query bleibt an der Auskunft. */
export function appUrl(query = ""): string {
  return `${APP_PATH}${query}`;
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
 * Einstellungen oeffnen — und den Klick wiederholen, wenn er verloren ging.
 *
 * Der Knopf steht schon im Server-HTML, `<button>` ist also sofort „sichtbar",
 * reagiert aber erst nach der Hydration. Laufen beide Projekte (Desktop und
 * Mobil) gleichzeitig, kompiliert der Dev-Server fuer das eine Projekt,
 * waehrend das andere schon tippt — der erste Tipp faellt dann ins Leere.
 * Gemessen 22.12.: `settings-menu.spec` faellt im Parallelauf reproduzierbar
 * um, mit `--workers=1` laeuft derselbe Test in 9 s durch.
 *
 * Deshalb: kurz warten, und wenn das Menue nicht aufgeht, genau einmal neu
 * tippen. Der abschliessende `toBeVisible` bleibt Pflicht — ohne Menue
 * scheitert der Test weiterhin.
 */
export async function oeffneEinstellungen(page: Page): Promise<void> {
  const trigger = page.getByRole("button", { name: "Einstellungen" });
  const menu = page.getByRole("menu");
  await trigger.click();
  const offen = await menu
    .waitFor({ state: "visible", timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!offen) await trigger.click();
  await expect(menu).toBeVisible();
}
