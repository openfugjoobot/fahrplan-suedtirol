/** Wie der Vorschlag im EFA gefunden wurde; bestimmt Gruppe und Icon. */
export type StopKind = "stop" | "address" | "street" | "poi";

export interface Stop {
  id: string;
  name: string;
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
