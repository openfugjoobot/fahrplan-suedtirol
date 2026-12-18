/**
 * Ortsname aus EFA-Haltestellendaten.
 *
 * Reine Text-Hilfe, KEINE eigene Datenquelle und keine Übersetzung: EFA
 * schreibt den Ort mal als Präfix in den Namen ("Bozen, Rittner Seilbahn"),
 * mal separat in `place`/`locality`. Diese Funktion schneidet nur den Präfix
 * ab. Was EFA nicht deutsch liefert, wird nicht ersetzt.
 */
export function placePrefix(value: string | undefined | null): string | null {
  const text = (value ?? "").trim();
  const index = text.indexOf(",");
  if (index <= 0) return null;
  const prefix = text.slice(0, index).trim();
  return prefix || null;
}

/**
 * Umkehrung von `withPlacePrefix`: entfernt ein exakt passendes Ortspräfix.
 * EFA liefert Haltestellennamen als "Ort, Haltestelle"; angezeigt wird der Name
 * ohne Ort, weil der Ort daneben steht.
 */
export function stripPlacePrefix(name: string, place: string): string {
  if (!place) return name;
  const prefix = `${place}, `;
  return name.length > prefix.length && name.startsWith(prefix)
    ? name.slice(prefix.length).trim()
    : name;
}

/** Setzt den Ort vor den Namen — außer er steht schon dort. */
export function withPlacePrefix(place: string | undefined, name: string): string {
  if (!place) return name;
  return name.startsWith(`${place},`) ? name : `${place}, ${name}`;
}

/**
 * Kurzer Haltestellenname fuer die Anzeige: EFA schreibt "Ort, Haltestelle".
 * Der Begleiter zeigt nur den Haltestellenteil — der Ort wiederholt sich in
 * jeder Zeile und sprengt auf dem Telefon die Etappenkoepfe. Namen ohne Komma
 * (z. B. "Bahnhof Bozen") bleiben unveraendert.
 */
export function shortStopName(name: string | undefined | null): string {
  const text = (name ?? "").trim();
  const index = text.indexOf(",");
  return index > 0 ? text.slice(index + 1).trim() : text;
}
