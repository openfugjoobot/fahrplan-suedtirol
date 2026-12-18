/**
 * Schriftgroesse der App: klein, normal, gross.
 *
 * Geschaltet wird ueber `data-text-size` am `<html>`; das CSS setzt daraus die
 * Wurzel-Schriftgroesse, und weil alle Text- und Abstandsmasse rem-basiert sind,
 * skaliert die ganze Oberflaeche mit (wie ein sanfter Zoom). Normal ist der
 * Browser-Standard und braucht keine CSS-Regel.
 *
 * Hier, damit Layout (Boot-Skript) und Kopfzeile (Auswahl) dieselbe Quelle
 * benutzen — wie bei der Darstellung (`theme.ts`).
 */

import { APP_PATH } from "@/i18n/config";
import {
  LEGACY_STORAGE_PREFIX,
  STORAGE_KEYS,
  getStoredItem,
  setStoredItem,
} from "@/lib/storageKeys";

export type TextSize = "small" | "normal" | "large";

/**
 * Nur die Auskunft skaliert — die Landing Page bleibt aussen vor (Spec: „ganze
 * Auskunft"). Sonst erbte sie das Attribut und ihre rem-Breiten aenderten sich,
 * waehrend ihr Text in px bleibt.
 */
export const APP_PATH_PATTERN = new RegExp(`/(${Object.values(APP_PATH).join("|")})(/|$)`);

export const TEXT_SIZE_KEY = STORAGE_KEYS.textSize;
const LEGACY_TEXT_SIZE_KEY = `${LEGACY_STORAGE_PREFIX}text-size`;

/** Reihenfolge im Menue: klein, normal, gross. */
export const TEXT_SIZE_ORDER: TextSize[] = ["small", "normal", "large"];

export function isTextSize(value: unknown): value is TextSize {
  return value === "small" || value === "normal" || value === "large";
}

/** Stufe am `<html>` setzen; die Wurzel-Schriftgroesse folgt per CSS. */
export function applyTextSize(size: TextSize): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.textSize = size;
}

/**
 * Gespeicherte Stufe anwenden. Ohne gueltige Wahl bleibt es bei `normal`.
 *
 * Fuer Seiten, die NICHT das Inline-Skript im Kopf ausfuehren — die 404-Seite
 * wird erst im Browser gerendert und wendet die Stufe selbst an.
 */
export function applyStoredTextSize(): void {
  if (typeof window === "undefined") return;
  const wahl = getStoredItem(TEXT_SIZE_KEY);
  applyTextSize(isTextSize(wahl) ? wahl : "normal");
}

export function writeTextSize(size: TextSize): void {
  setStoredItem(TEXT_SIZE_KEY, size);
}

/**
 * Ganz frueh im Dokument: gespeicherte Stufe setzen, bevor das erste Bild steht.
 * Ohne dieses Skript startet die App bei Normal und springt erst nach dem Laden
 * auf die gewaehlte Groesse.
 */
export const TEXT_SIZE_BOOT_SCRIPT = `
(function () {
  try {
    /* Nur die Auskunft skaliert; die Landing Page bleibt aussen vor. */
    if (!new RegExp(${JSON.stringify(APP_PATH_PATTERN.source)}).test(window.location.pathname)) return;
    var wahl = window.localStorage.getItem(${JSON.stringify(TEXT_SIZE_KEY)});
    if (wahl === null) {
      wahl = window.localStorage.getItem(${JSON.stringify(LEGACY_TEXT_SIZE_KEY)});
      if (wahl !== null) {
        window.localStorage.setItem(${JSON.stringify(TEXT_SIZE_KEY)}, wahl);
        window.localStorage.removeItem(${JSON.stringify(LEGACY_TEXT_SIZE_KEY)});
      }
    }
    if (wahl !== "small" && wahl !== "normal" && wahl !== "large") wahl = "normal";
    document.documentElement.dataset.textSize = wahl;
  } catch (fehler) {
    /* Ohne Speicher gilt normal. */
  }
})();
`;
