/**
 * Dauer einheitlich lesbar: ab einer Stunde "3:36 h", darunter "38 min".
 * Eingabe ist die EFA-Uhr ("03:36") oder eine Minutenzahl.
 */
export function formatDuration(input: string | number): string {
  const minutes = typeof input === "number" ? input : clockToMinutes(input);
  if (minutes == null) return String(input);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}:${String(rest).padStart(2, "0")} h` : `${rest} min`;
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
