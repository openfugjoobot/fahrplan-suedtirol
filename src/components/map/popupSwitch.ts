/**
 * Welches Popup ist offen — Haltestelle oder Fahrzeug?
 *
 * Auf der Karte gibt es zwei Popup-Arten mit verschiedenen Lebensdauern:
 * das Haltestellen-Popup (mit Abfahrten, Start/Ziel) und das Fahrzeug-Popup
 * (folgt dem Bus). Beide dürfen nie gleichzeitig offen sein (gemeldet
 * 12.11.) — sie überlappen sich auf dem Telefon und man weiß nicht mehr,
 * welches gerade spricht.
 *
 * Deshalb EIN Besitzer, nicht zwei Zustände: dieses Modul merkt sich, was
 * offen ist, und schließt beim Wechsel das andere.
 */
export type PopupOwner = "stop" | "vehicle";

export interface PopupSwitch {
  /** Was gerade offen ist. */
  owner: () => PopupOwner | null;
  /**
   * Öffnen: schließt das andere Popup (falls offen) und merkt sich den neuen
   * Besitzer. Gibt `false` zurück, wenn das Umschalten nicht nötig ist.
   */
  claim: (owner: PopupOwner, closeOther: () => void) => void;
  /** Geschlossen: nur freigeben, wenn es der eigene Besitzer ist. */
  release: (owner: PopupOwner) => void;
}

export function createPopupSwitch(): PopupSwitch {
  let current: PopupOwner | null = null;
  return {
    owner: () => current,
    claim: (owner, closeOther) => {
      if (current && current !== owner) closeOther();
      current = owner;
    },
    release: (owner) => {
      if (current === owner) current = null;
    },
  };
}
