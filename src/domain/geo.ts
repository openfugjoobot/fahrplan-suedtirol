/**
 * Koordinaten und Entfernungen — die gemeinsame Grundlage.
 *
 * EFA liefert Koordinaten als `"lon,lat"` (Länge zuerst). Diese Datei ist die
 * eine Stelle, die daraus Zahlen macht; vorher stand das `split(",")` in
 * `lib/coords.ts` **und** noch einmal in `domain/companion.ts`. Sie liegt in
 * der Domäne, weil der Begleiter sie braucht und `domain` nichts von `lib`
 * wissen darf; `lib/coords.ts` reicht sie weiter, damit die Aufrufer bei
 * ihrem Pfad bleiben.
 *
 * **Zwei** Entfernungsrechnungen gibt es bewusst, und sie unterscheiden sich
 * nur in der Genauigkeit, nicht im Ergebnis:
 * - `metersBetween` hier: ebene Näherung (Breitengrad × 111 km, Längengrad
 *   mit `cos(Breite)`). Reicht für Fangbereiche und kurze Wege im Begleiter.
 * - `lib/geo.ts#distanceMeters`: Haversine, gerundet. Für die Umkreissuche,
 *   wo EFA die Entfernung je Halt selbst mitgibt und unsere Zahl nur der
 *   Rückfall für weiter entfernte Halte ist.
 * Dass es zwei sind, ist Absicht; dass es vier waren (zwei davon Kopien,
 * eine davon tot), war keine.
 */

/** `"lon,lat"` → Punkt. Unbrauchbare Werte ergeben `null`. */
export function parseCoords(coords?: string | null): { lat: number; lon: number } | null {
  if (!coords) return null;
  const teile = coords.split(",");
  // Ohne zweite Zahl gibt es keinen Punkt (Number(undefined) ist NaN und
  // faellt unten durch dieselbe Pruefung).
  const lon = Number(teile[0]);
  const lat = Number(teile[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  // EFA liefert "lon,lat". Projektierte Koordinaten aus alten Antworten sind
  // keine gültigen WGS84-Werte und werden verworfen, statt zu raten.
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

/** Luftlinie in Metern (ebene Näherung, für kurze Strecken ausreichend). */
export function metersBetween(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLon = (b.lon - a.lon) * toRad;
  const lat = (a.lat + b.lat) / 2;
  const x = dLon * Math.cos(lat * toRad);
  return Math.hypot(dLat, x) * 6_371_000;
}
