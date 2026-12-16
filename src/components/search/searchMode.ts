/**
 * Welche Eingabe die Suchkarte zeigt: die normale Maske oder die Schnellwahl
 * (Ring). Der Zustand bleibt erhalten (Wunsch 16.12.).
 *
 * Neue Einstellung, deshalb unter `sta-mbk:*` (AGENTS.md).
 */
export type SearchMode = "mask" | "ring";

export const SEARCH_MODE_KEY = "sta-mbk:search-mode";

/** Gespeicherter Modus; ohne gueltigen Wert die normale Maske. */
export function readSearchMode(): SearchMode {
  if (typeof window === "undefined") return "mask";
  try {
    return window.localStorage.getItem(SEARCH_MODE_KEY) === "ring" ? "ring" : "mask";
  } catch {
    return "mask";
  }
}

export function writeSearchMode(mode: SearchMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SEARCH_MODE_KEY, mode);
  } catch {
    /* privater Modus: gilt nur fuer diese Sitzung. */
  }
}
