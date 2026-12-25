/** Eine Zeile im Inhaltsverzeichnis. Die Seitennummer ist der Index + 1. */
export type PageTag = "foundation" | "module" | "flow" | "reference";

export interface PageMeta {
  id: string;
  title: string;
  tag: PageTag;
}

export const PAGE_META: PageMeta[] = [
  { id: "cover", title: "Cover and contents", tag: "reference" },
  { id: "colors-base", title: "Brand, text and surfaces", tag: "foundation" },
  { id: "colors-status", title: "Status colours and contrast", tag: "foundation" },
  { id: "colors-lines", title: "Line colours by mode", tag: "foundation" },
  { id: "colors-map", title: "Map palette", tag: "foundation" },
  { id: "type", title: "Two families, one scale", tag: "foundation" },
  { id: "form", title: "Grid, radii, shadows, sizes", tag: "foundation" },
  { id: "motion", title: "Motion explains state", tag: "foundation" },
  { id: "icons", title: "Icon set", tag: "foundation" },
  { id: "shell", title: "Shell and navigation", tag: "module" },
  { id: "surfaces", title: "Sheets and layers", tag: "module" },
  { id: "search-field", title: "Search field and suggestions", tag: "module" },
  { id: "search-mask", title: "Search mask and filters", tag: "module" },
  { id: "results-row", title: "Result row", tag: "module" },
  { id: "results-list", title: "Result list, paging, states", tag: "module" },
  { id: "detail", title: "Detail and legs", tag: "module" },
  { id: "departures", title: "Departures", tag: "module" },
  { id: "messages", title: "Messages", tag: "module" },
  { id: "map", title: "Map", tag: "module" },
  { id: "companion", title: "The trip companion", tag: "module" },
  { id: "fares", title: "Fares and journey book", tag: "module" },
  { id: "pwa", title: "PWA and install", tag: "module" },
  { id: "data-flow", title: "Data flow", tag: "module" },
  { id: "flow-search", title: "Flow: find a connection", tag: "flow" },
  { id: "flow-delay", title: "Flow: delay and connection", tag: "flow" },
  { id: "flow-cancel", title: "Flow: cancellation and message", tag: "flow" },
  { id: "flow-theme", title: "Flow: dark mode and large text", tag: "flow" },
  { id: "rules", title: "Rules and accessibility", tag: "reference" },
  { id: "index", title: "Index and checklist", tag: "reference" },
];

export const TOTAL_PAGES = PAGE_META.length;

export function pageNumber(id: string): number {
  const index = PAGE_META.findIndex((page) => page.id === id);
  if (index < 0) throw new Error(`Unbekannte Seite: ${id}`);
  return index + 1;
}
