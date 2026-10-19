import type { Connection } from "@/domain/connection";

/** Identität einer Verbindung: Abfahrt und Ankunft. */
function key(connection: Connection): string {
  return `${connection.depart}|${connection.arrive}`;
}

/**
 * Ergänzt eine Ergebnisliste um weitere Verbindungen, ohne Doppelte —
 * EFA liefert beim Blättern überlappende Seiten.
 */
export function appendUnique(existing: Connection[], incoming: Connection[]): Connection[] {
  const seen = new Set(existing.map(key));
  const out = [...existing];
  for (const connection of incoming) {
    const id = key(connection);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(connection);
  }
  // Nach Abfahrt sortieren: Seiten kommen in beliebiger Richtung herein.
  return out.sort((a, b) => (a.depart ?? "").localeCompare(b.depart ?? ""));
}
