import {
  LEGACY_STORAGE_PREFIX,
  STORAGE_KEYS,
  getStoredItem,
  setStoredItem,
} from "@/lib/storageKeys";

/**
 * Welche Eingabe die Suchkarte zeigt: die normale Maske oder die Schnellwahl
 * (Ring). Der Zustand bleibt erhalten (Wunsch 16.12.).
 */
export type SearchMode = "mask" | "ring";

export const SEARCH_MODE_KEY = STORAGE_KEYS.searchMode;
const LEGACY_SEARCH_MODE_KEY = `${LEGACY_STORAGE_PREFIX}search-mode`;

/** Gespeicherter Modus; ohne gueltigen Wert die normale Maske. */
export function readSearchMode(): SearchMode {
  return getStoredItem(SEARCH_MODE_KEY) === "ring" ? "ring" : "mask";
}

export function writeSearchMode(mode: SearchMode): void {
  setStoredItem(SEARCH_MODE_KEY, mode);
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
    if (modus === null) {
      modus = window.localStorage.getItem(${JSON.stringify(LEGACY_SEARCH_MODE_KEY)});
      if (modus !== null) {
        window.localStorage.setItem(${JSON.stringify(SEARCH_MODE_KEY)}, modus);
        window.localStorage.removeItem(${JSON.stringify(LEGACY_SEARCH_MODE_KEY)});
      }
    }
    document.documentElement.dataset.searchMode = modus === "ring" ? "ring" : "mask";
  } catch (fehler) {
    document.documentElement.dataset.searchMode = "mask";
  }
})();
`;
