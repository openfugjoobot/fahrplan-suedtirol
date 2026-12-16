import type { Stop } from "@/domain/stop";

/**
 * Die Halte rund um den Ring: Favoriten zuerst, dann zuletzt gesuchte —
 * doppelt entfernt, der eigene Standort (Mitte) ausgelassen.
 *
 * Hoehere Prioritaet = frueher im Ergebnis: die haeufig genutzten Halte
 * stehen oben, dann die frisch gesuchten. `max` haelt den Ring uebersichtlich —
 * drei Kreise reichen am Ring, mehr verdecken sich (Wunsch 16.12.).
 */
export function buildRingNodes(
  favorites: Stop[],
  recent: Stop[],
  excludeId: string | null,
  max = 3,
): Stop[] {
  const seen = new Set<string>();
  if (excludeId) seen.add(excludeId);
  const out: Stop[] = [];
  for (const stop of [...favorites, ...recent]) {
    if (!stop?.id || seen.has(stop.id)) continue;
    seen.add(stop.id);
    out.push(stop);
    if (out.length >= max) break;
  }
  return out;
}
