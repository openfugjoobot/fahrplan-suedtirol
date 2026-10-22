import type { Stop } from "@/domain/stop";

/**
 * Name zum Speichern und Teilen: mit Ort, damit der Eintrag eindeutig bleibt
 * („Bozen, Busbahnhof“ statt nur „Busbahnhof“). Ältere Einträge ohne
 * `fullName` bekommen den Ort aus `place` vorangestellt.
 */
export function storedName(stop: Stop): string {
  if (stop.fullName) return stop.fullName;
  if (stop.place && stop.name && !stop.name.startsWith(`${stop.place},`)) {
    return `${stop.place}, ${stop.name}`;
  }
  return stop.name;
}

/** Kopie eines Stops mit vollständigem Namen — für Speicher und Verlauf. */
export function withStoredName(stop: Stop): Stop {
  return { ...stop, name: storedName(stop) };
}
