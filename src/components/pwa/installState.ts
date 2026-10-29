/**
 * Gemeinsamer Installationszustand für Leiste und Landing-Knopf.
 *
 * Vorher prüfte nur die Leiste `isStandalone()`, und auch dort nur einmal beim
 * Mounten. Der Knopf auf der Landing Page prüfte es gar nicht — wer die App
 * schon installiert hatte, sah dort bei jedem Besuch wieder „App installieren"
 * (gemeldet 29.10.). Beide Aufrufer teilen sich jetzt diese Regeln.
 */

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
 *
 * `isStandalone()` beantwortet „läuft sie gerade als App". Das ist NICHT
 * dasselbe wie „ist sie installiert": in einem Browser-Tab neben der
 * installierten App ist `display-mode` normal. Deshalb zusätzlich das
 * gespeicherte Merkmal, das `appinstalled` setzt — es gilt im Browser wie in
 * der App.
 */
const INSTALLED_KEY = "fahrplan:installed";

export function merkeInstalliert(): void {
  try {
    window.localStorage.setItem(INSTALLED_KEY, "1");
  } catch {
    /* Ohne Speicher bleibt nur der display-mode. */
  }
}

export function istInstalliert(): boolean {
  if (isStandalone()) return true;
  try {
    return window.localStorage.getItem(INSTALLED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Nach dem Wegtippen eine Woche Ruhe. */
const DISMISS_KEY = "fahrplan:install-bar";
const DISMISS_DAYS = 7;

export function dismissedRecently(): boolean {
  try {
    const wert = window.localStorage.getItem(DISMISS_KEY);
    if (!wert) return false;
    const zeit = Number(wert);
    if (!Number.isFinite(zeit)) return true;
    return Date.now() - zeit < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    // Kein Speicher (privater Modus): lieber nicht zeigen als bei jedem Aufruf.
    return true;
  }
}

export function dismissInstallHint(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    /* egal */
  }
}
