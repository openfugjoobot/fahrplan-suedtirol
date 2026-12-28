/**
 * HTML, das durch `sanitizeEfaHtml` gegangen ist.
 *
 * EFA liefert Meldungstexte als HTML. Gerendert werden sie mit
 * `dangerouslySetInnerHTML` — das ist nur sicher, solange vorher bereinigt
 * wurde. Diese Bedingung stand bisher als Kommentar am Rendering und als
 * Zusage an den Aufrufer: „Bereinigtes EFA-HTML, nie roher Wire-Text." Ein
 * neuer Mapper, der `content` direkt durchreicht, hätte sie gebrochen, ohne
 * dass etwas gemeckert hätte.
 *
 * Der Typ macht daraus eine Regel: `SanitizedHtml` entsteht nur in
 * `src/efa/sanitize.ts`. Wer es braucht, muss bereinigen. Das ist derselbe
 * Gedanke wie bei `Punctuality` — „pünktlich" kann nicht behauptet werden,
 * weil die Union es nicht hergibt.
 */
export type SanitizedHtml = string & { readonly __sanitizedHtml: "efa" };
