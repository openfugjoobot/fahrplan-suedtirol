/**
 * Schriftgroesse der App: klein, normal, gross.
 *
 * Die drei Stufen setzt `globals.css` auf 100 %, 112,5 % und 125 %; ohne Wahl
 * gilt „normal" (18 px). Hier liegt die Quelle fuer Layout (Boot-Skript) und
 * Kopfzeile (Auswahl) — wie bei der Darstellung (`theme.ts`).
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
 * Auskunft"). Ihre Texte stehen in rem und folgen daher der
 * Browser-Schriftgroesse, nicht der App-Einstellung.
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
