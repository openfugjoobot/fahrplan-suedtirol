/**
 * Dauer einheitlich lesbar: ab einer Stunde "3:36 h", darunter "38 min".
 * Eingabe ist die EFA-Uhr ("03:36") oder eine Minutenzahl.
 *
 * Der sichtbare Text bleibt kompakt. Fuer Screenreader gibt es
 * `durationParts` — daraus baut `components/ui/DurationText` den
 * ausgeschriebenen Text ("1 Stunde 41 Minuten"). Ohne das lesen
 * Screenreader die kompakte Form als Uhrzeit ("ein Uhr einundvierzig").
 */
export function formatDuration(input: string | number): string {
  const parts = durationParts(input);
  if (!parts) return String(input);
  return parts.hours > 0
    ? `${parts.hours}:${String(parts.minutes).padStart(2, "0")} h`
    : `${parts.minutes} min`;
}

/**
 * Dauer in Stunden und Minuten — eine Quelle der Wahrheit fuer Anzeige und
 * Vorlesetext. `null`, wenn die Eingabe keine Dauer ist.
 */
export function durationParts(
  input: string | number,
): { hours: number; minutes: number } | null {
  const minutes = typeof input === "number" ? input : clockToMinutes(input);
  if (minutes == null || !Number.isFinite(minutes) || minutes < 0) return null;
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** "03:36" -> 216. Gibt null zurück, wenn die Eingabe keine Uhr ist. */
export function clockToMinutes(clock: string): number | null {
  const [h, m] = clock.split(":");
  const hours = Number(h);
  const minutes = Number(m);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

/** Gesamtdauer einer Verbindung in Minuten (aus den Etappen). */
export function connectionMinutes(legs: Array<{ durationMin: number }>): number {
  return legs.reduce((sum, leg) => sum + (leg.durationMin || 0), 0);
}
