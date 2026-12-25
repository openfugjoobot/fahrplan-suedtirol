/**
 * Welche Fläche wo liegt — reine Entscheidungen aus `TimetableApp`.
 * Beide Ausdrücke standen als lange Bedingung im Komponentenrumpf und
 * spiegelten Render-Bedingungen, die woanders standen. Wer eines der Blätter
 * umbaut, musste die Bedingung an drei Stellen mitdenken; hier steht sie
 * einmal, mit Namen und Test.
 */

import type { SearchMode } from "@/components/search/searchMode";

export interface SheetInput {
  /** Nur auf dem Telefon liegt die Liste als Blatt über der Karte. */
  isMobile: boolean;
  /** Einstellungen liegen als Sheet über allem; die Kartenknöpfe weichen. */
  settingsOpen: boolean;
  messagesOpen: boolean;
  companionOpen: boolean;
  /** Index der Verbindung, deren Tarife offen sind (`null` = keine). */
  fareIndex: number | null;
  /** Gibt es zu `fareIndex` eine Verbindung? Ohne sie kein Tarif-Blatt. */
  fareShown: boolean;
  /** Detail offen — Verbindung oder Fahrzeugverlauf. */
  detailOpen: boolean;
  /** Austrittsanimation des Details laeuft noch (Blatt ist noch im Baum). */
  sheetPraesent: boolean;
  /** Uhrzeit- oder Filterfeld der Suchkarte offen: alles unten tritt weg. */
  trayOpen: boolean;
  /** Ergebnisliste zeigen. */
  showResult: boolean;
  /** „In der Nähe" beim Start. */
  startupNearby: boolean;
  /** Gibt es Inhalte für die Liste (Verbindungen, Abfahrten oder laufende Suche)? */
  listFilled: boolean;
}

/**
 * Steht unten ein Blatt? Die Kartenbedienung weicht dann zur Seite.
 * Reihenfolge der Ebenen, von oben nach unten: Einstellungen, Meldungen,
 * Fahrtbegleiter, Tarife, Detail, Liste. Einstellungen, Meldungen und das
 * offene Zeit-/Filterfeld schlagen alles andere — sie liegen darueber und
 * brauchen die Höhe.
 */
export function bottomSheetVisible(input: SheetInput): boolean {
  if (!input.isMobile) return false;
  if (input.settingsOpen) return true;
  if (input.messagesOpen) return true;
  if (input.companionOpen) return true;
  if (input.fareIndex !== null && input.fareShown) return true;

  const uhrzeitOffen = input.trayOpen;
  /*
    `fareIndex === null` gehoert dazu: bleibt der Tarif-Index stehen, waehrend
    die Verbindung wegfaellt (`fareConnection` wird beim Schliessen des Details
    frei), darf darunter nicht das Detail aufklappen.
  */
  if ((input.detailOpen || input.sheetPraesent) && input.fareIndex === null && !uhrzeitOffen) {
    return true;
  }

  return (
    !uhrzeitOffen &&
    (input.showResult || input.startupNearby) &&
    input.listFilled &&
    !input.detailOpen
  );
}

export interface CardInput {
  searchMode: SearchMode;
  isMobile: boolean;
  /** Suchmaske schmal (berührtes Blatt oder aufgeklappte Kartenbedienung). */
  searchCompact: boolean;
  showResult: boolean;
  /** Ring per Tipp auf die Karte zur Zeile gemacht. */
  ringCollapsed: boolean;
}

export interface CardLayout {
  /** Ring liegt zugeklappt als Zeile. */
  ringCompact: boolean;
  /** Maske liegt schmal da. */
  maskCompact: boolean;
  /** Die sichtbare Karte ist aufgeklappt — nur dann lässt sie sich wischen. */
  searchExpanded: boolean;
}

/**
 * Zugeklappt oder nicht — je Suchfläche anders.
 * Der Ring klappt ausserdem bei einer angezeigten Suche zu; ein Tipp auf die
 * Karte macht ihn aber immer zur Zeile. Die Maske kennt nur
 * `searchCompact`. `searchExpanded` steuert Wischen und den Indikator unter
 * der Karte (zwei Punkte für die zwei Masken).
 */
export function cardLayout(input: CardInput): CardLayout {
  const ringCompact = input.isMobile && (input.ringCollapsed || (input.searchCompact && input.showResult));
  const maskCompact = input.isMobile && input.searchCompact;
  const searchExpanded = input.searchMode === "ring" ? !ringCompact : !maskCompact;
  return { ringCompact, maskCompact, searchExpanded };
}
