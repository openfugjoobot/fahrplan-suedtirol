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
export const APP_PATH = "/de/fahrplan";

/** `appUrl("?stop=…")` — Query bleibt an der Auskunft. */
export function appUrl(query = ""): string {
  return `${APP_PATH}${query}`;
}
