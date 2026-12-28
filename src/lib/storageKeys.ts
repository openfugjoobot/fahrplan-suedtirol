/**
 * Zentrale localStorage-Schluessel der App.
 * Frueher hiessen sie `sta-mbk:*` (Prototyp); jetzt neutral unter `fahrplan:*`.
 * Bestehende Werte werden beim ersten Lesen automatisch vom alten Schluessel
 * uebernommen und der alte Schluessel danach entfernt, damit niemand Favoriten,
 * Verlauf oder Einstellungen verliert.
 */
export const STORAGE_PREFIX = "fahrplan:";
export const LEGACY_STORAGE_PREFIX = "sta-mbk:";

export const STORAGE_KEYS = {
  favorites: `${STORAGE_PREFIX}favorites`,
  history: `${STORAGE_PREFIX}history`,
  filters: `${STORAGE_PREFIX}filters`,
  modes: `${STORAGE_PREFIX}modes`,
  stops: `${STORAGE_PREFIX}stops`,
  searchMode: `${STORAGE_PREFIX}search-mode`,
  textSize: `${STORAGE_PREFIX}text-size`,
  vehicles: `${STORAGE_PREFIX}vehicles`,
  alertSeen: `${STORAGE_PREFIX}alert-seen`,
  fareTicket: `${STORAGE_PREFIX}fare-ticket`,
  pushDisabled: `${STORAGE_PREFIX}push-disabled`,
  nearbyOnStart: `${STORAGE_PREFIX}nearby-on-start`,
  companion: `${STORAGE_PREFIX}companion`,
  journey: `${STORAGE_PREFIX}journey`,
  installed: `${STORAGE_PREFIX}installed`,
  installBar: `${STORAGE_PREFIX}install-bar`,
} as const;

function legacyKeyFor(key: string): string | null {
  if (!key.startsWith(STORAGE_PREFIX)) return null;
  return `${LEGACY_STORAGE_PREFIX}${key.slice(STORAGE_PREFIX.length)}`;
}

/** String lesen; fehlt der neue Schluessel, wird ein alter `sta-mbk:*`-Wert migriert. */
export function getStoredItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const current = window.localStorage.getItem(key);
    if (current !== null) return current;
    const legacy = legacyKeyFor(key);
    if (!legacy) return null;
    const old = window.localStorage.getItem(legacy);
    if (old === null) return null;
    try {
      window.localStorage.setItem(key, old);
      window.localStorage.removeItem(legacy);
    } catch {
      /* nur lesen moeglich: Wert trotzdem zurueckgeben. */
    }
    return old;
  } catch {
    return null;
  }
}

/** String schreiben und einen alten Schluessel desselben Namens aufraeumen. */
export function setStoredItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
    const legacy = legacyKeyFor(key);
    if (legacy) window.localStorage.removeItem(legacy);
  } catch {
    /* privater Modus oder voller Speicher. */
  }
}

export function removeStoredItem(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
    const legacy = legacyKeyFor(key);
    if (legacy) window.localStorage.removeItem(legacy);
  } catch {
    /* egal */
  }
}

/**
 * Ist `localStorage` benutzbar? Im privaten Modus wirft schon das Schreiben.
 * `getStoredItem` verschluckt solche Fehler und liefert dann `null` — wer
 * „kein Wert" von „kein Speicher" unterscheiden muss, fragt hier nach.
 */
export function storageAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const probe = `${STORAGE_PREFIX}probe`;
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}
