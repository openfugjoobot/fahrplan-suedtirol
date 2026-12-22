/**
 * Die Breiten, an denen das Layout umbaut — eine Stelle.
 *
 * Drei Stellen im Code fragten dasselbe mit eigenen Zahlen (1332 in der
 * Auskunft, 900 auf der Landing Page, dazu `md:` in Tailwind). Zwei davon
 * stehen jetzt hier; `md:` (768 px) kann nicht hierher, weil Tailwind seine
 * Klassen zur Bauzeit erzeugt — dort bleibt der Breakpoint im Klassennamen,
 * und wer ihn ändert, ändert ihn in `src/app/globals.css`/den Komponenten.
 */

/**
 * Ab hier stehen Liste, Detail und Preise nebeneinander (je 420 px plus
 * Abstände). Unter dieser Breite übernehmen die Preise den Platz des Details.
 * Gemessen, nicht gerechnet.
 */
export const THREE_COLUMN_MIN = 1332;

/** Ab hier stehen die fuenf App-Ansichten nebeneinander statt im Wischstreifen. */
export const LANDING_WIDE_MIN = 900;
