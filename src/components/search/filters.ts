import type { SearchOptions } from "@/domain/searchOptions";
import { storage } from "@/lib/storage";

/**
 * Wirksame Filter (gegen EFA geprueft, 25.10.): `routeType` (leastwalking
 * laesst Fusswege weg) und `maxChanges`. Entfernt: Verkehrsmittel (steht in
 * der Hauptmaske), Fussweg-Geschwindigkeit (`changeSpeed`), Fahrradmitnahme
 * (`bikeTakeAlong` — kein gueltiger Optionsname) und seit 17.12. auch die
 * Barrierefreiheit-Haekchen `noStairs`/`longDistance` (Wunsch: „Filter
 * entfernen"). Die EFA-Parameter bleiben im Wire-Format, die App setzt sie
 * nur nicht mehr.
 */
export const DEFAULT_FILTERS: SearchOptions = {
  routeType: "leasttime",
  maxChanges: null,
};

/**
 * Nur die ECHTEN Abweichungen vom Standard aus einem Options-Objekt. Noetig,
 * weil das Formular beim ersten Rendern die Standardwerte traegt (sie werden
 * weitergereicht) — die duerfen die gespeicherten Filter nicht verdecken.
 * Ein Zuruecksetzen wirkt trotzdem: es schreibt die Standardwerte in den
 * Speicher, und die sind dann der gespeicherte Stand.
 */
export function chosenFilters(options?: SearchOptions | null): Partial<SearchOptions> {
  if (!options) return {};
  const out: Partial<SearchOptions> = {};
  if (options.routeType && options.routeType !== DEFAULT_FILTERS.routeType) {
    out.routeType = options.routeType;
  }
  if (options.maxChanges != null) out.maxChanges = options.maxChanges;
  return out;
}

/**
 * Wirksame Filter: Standardwerte < gespeicherte Werte < echte Auswahl aus dem
 * Formular. Dieselbe Reihenfolge nutzt die Suchmaske.
 */
export function effectiveFilters(formOptions?: SearchOptions | null): SearchOptions {
  return { ...DEFAULT_FILTERS, ...(storage.filters() ?? {}), ...chosenFilters(formOptions) };
}

/** Wie viele Filter vom Standard abweichen (Zahl am Filter-Knopf). */
export function activeFilterCount(filters: SearchOptions): number {
  let count = 0;
  if (filters.routeType && filters.routeType !== "leasttime") count += 1;
  if (filters.maxChanges != null) count += 1;
  return count;
}
