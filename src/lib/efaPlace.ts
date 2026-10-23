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
