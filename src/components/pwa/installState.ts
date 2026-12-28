/**
 * Gemeinsamer Installationszustand für Leiste und Landing-Knopf.
 * Vorher prüfte nur die Leiste `isStandalone()`, und auch dort nur einmal beim
 * Mounten. Der Knopf auf der Landing Page prüfte es gar nicht — wer die App
 * schon installiert hatte, sah dort bei jedem Besuch wieder „App installieren"
 * Beide Aufrufer teilen sich jetzt diese Regeln.
 *
 * Die beiden Schlüssel stehen seit dem Audit in `STORAGE_KEYS`: sie waren die
 * einzigen echten `localStorage`-Einträge, die am zentralen Vertrag vorbei
 * liefen — ohne Eintrag in der Liste und ohne Migration der alten
 * `sta-mbk:*`-Werte.
 */
import { STORAGE_KEYS, getStoredItem, setStoredItem, storageAvailable } from "@/lib/storageKeys";

/** Läuft die App als installierte App (eigenes Fenster, eigenes Icon)? */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    // iOS meldet es nicht über display-mode, sondern über navigator.standalone.
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

/**
 * Ist die App nachweislich installiert?
 * `isStandalone()` beantwortet „läuft sie gerade als App". Das ist NICHT
 * dasselbe wie „ist sie installiert": in einem Browser-Tab neben der
 * installierten App ist `display-mode` normal. Deshalb zusätzlich das
 * gespeicherte Merkmal, das `appinstalled` setzt — es gilt im Browser wie in
 * der App.
 */
const INSTALLED_KEY = STORAGE_KEYS.installed;

export function merkeInstalliert(): void {
  setStoredItem(INSTALLED_KEY, "1");
}

export function istInstalliert(): boolean {
  if (isStandalone()) return true;
  return getStoredItem(INSTALLED_KEY) === "1";
}

/** Nach dem Wegtippen eine Woche Ruhe. */
const DISMISS_KEY = STORAGE_KEYS.installBar;
const DISMISS_DAYS = 7;

export function dismissedRecently(): boolean {
  const wert = getStoredItem(DISMISS_KEY);
  /*
    Kein Speicher (privater Modus): lieber nicht zeigen als bei jedem Aufruf —
    das Wegtippen liesse sich nicht merken.
  */
  if (wert === null) return !storageAvailable();
  const zeit = Number(wert);
  // Unlesbarer Wert: ebenfalls nicht zeigen.
  if (!Number.isFinite(zeit)) return true;
  return Date.now() - zeit < DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

export function dismissInstallHint(): void {
  setStoredItem(DISMISS_KEY, String(Date.now()));
}
