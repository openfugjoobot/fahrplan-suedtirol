import catalog from "./catalog.json";

export type CatalogKind = "live" | "shot";

export interface CatalogEntry {
  id: string;
  name: string;
  file: string;
  export: string;
  kind: CatalogKind;
  props: string;
  adr: string | null;
  page: string;
  shots?: string[];
}

/** EINE Quelle für Modul-Index, Seiten und die Prüfung im Build. */
export const CATALOG = catalog as { modules: CatalogEntry[] };

export function catalogByPage(page: string): CatalogEntry[] {
  return CATALOG.modules.filter((entry) => entry.page === page);
}
