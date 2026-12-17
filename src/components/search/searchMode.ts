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

/**
 * Setzt den gespeicherten Modus VOR dem ersten Bild auf `<html>`.
 *
 * Ohne das zeigte die App beim Neuladen im Schnellwahl-Modus kurz die normale
 * Maske: der Server kennt nur die Maske, und React tauscht sie erst nach dem
 * Laden (gemeldet 17.12.). Ein Inline-Skript im `<head>` setzt das Merkmal,
 * CSS blendet die Maske dann bis zum Tausch aus.
 */
export const SEARCH_MODE_BOOT_SCRIPT = `
(function () {
  try {
    var modus = window.localStorage.getItem(${JSON.stringify(SEARCH_MODE_KEY)});
    document.documentElement.dataset.searchMode = modus === "ring" ? "ring" : "mask";
  } catch (fehler) {
    document.documentElement.dataset.searchMode = "mask";
  }
})();
`;
