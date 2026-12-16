import type { Stop } from "@/domain/stop";

/**
 * Die Halte rund um den Ring: nur Favoriten, doppelt entfernt, der eigene
 * Standort (Mitte) ausgelassen.
 *
 * Zuletzt gesuchte Halte bleiben draussen — der Ring ist die eigene Auswahl,
 * nicht der Verlauf (Wunsch 17.12.). `max` haelt ihn uebersichtlich: hoechstens
 * fuenf Halte.
 */
export function buildRingNodes(favorites: Stop[], excludeId: string | null, max = 5): Stop[] {
  const seen = new Set<string>();
  if (excludeId) seen.add(excludeId);
  const out: Stop[] = [];
  for (const stop of favorites) {
    if (!stop?.id || seen.has(stop.id)) continue;
    seen.add(stop.id);
    out.push(stop);
    if (out.length >= max) break;
  }
  return out;
}
