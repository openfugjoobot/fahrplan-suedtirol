import type { Stop } from "@/domain/stop";
import { withPlacePrefix } from "@/lib/efaPlace";

/**
 * Name zum Speichern und Teilen: mit Ort, damit der Eintrag eindeutig bleibt
 * („Bozen, Busbahnhof“ statt nur „Busbahnhof“). Ältere Einträge ohne
 * `fullName` bekommen den Ort aus `place` vorangestellt — dieselbe Regel wie
 * beim Lesen der EFA-Namen in `lib/efaPlace`.
 */
export function storedName(stop: Stop): string {
  if (stop.fullName) return stop.fullName;
  return withPlacePrefix(stop.place, stop.name);
}

/** Kopie eines Stops mit vollständigem Namen — für Speicher und Verlauf. */
export function withStoredName(stop: Stop): Stop {
  return { ...stop, name: storedName(stop) };
}
