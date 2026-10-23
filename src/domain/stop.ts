/**
 * Wie der Eintrag entstanden ist; bestimmt Gruppe und Symbol. `location` ist
 * der eigene Standort (GPS) — er bekommt überall ein eigenständiges Symbol,
 * damit er nie wie eine Haltestelle aussieht.
 */
export type StopKind = "stop" | "address" | "street" | "poi" | "location";

export interface Stop {
  id: string;
  /** Anzeigename ohne Ortspräfix (der Ort steht in `place`). */
  name: string;
  /**
   * Vollständiger Name wie von EFA geliefert („Bozen, Busbahnhof“). Wird
   * gespeichert (Favoriten, Verlauf) und geteilt — dort muss eindeutig sein,
   * welcher Busbahnhof gemeint ist.
   */
  fullName?: string;
  place?: string;
  coords?: string;
  /** EFA MOT list, e.g. "0,5,6" */
  modes?: string;
  /** Art des Treffers; ältere Aufrufer lassen es weg und meinen eine Haltestelle. */
  kind?: StopKind;
  /** EFA quality, höher ist besser; nur für die Sortierung innerhalb einer Gruppe. */
  quality?: number;
}

export interface Platform {
  name: string;
  area: string;
  gid: string;
  stopId: string;
  coords?: string;
}
