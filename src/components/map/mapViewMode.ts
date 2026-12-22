/**
 * Ausrichtung der Karte — die Modi der Kartenbedienung (Knopf unten rechts).
 *
 * Ein Knopf schaltet durch: `north` haelt die Karte nach Norden, `heading`
 * dreht sie mit dem Geraetekurs (Kompass). In beiden gibt der Modus die
 * Ausrichtung vor, das Drehen per Geste ist also aus; ein spaeterer Modus
 * "frei drehen" braucht nur einen weiteren Eintrag mit
 * `rotationLocked: false`.
 */
export type MapViewMode = "north" | "heading";

export interface MapViewModeSpec {
  id: MapViewMode;
  /** Drehen per Geste gesperrt? Der Modus gibt die Ausrichtung vor. */
  rotationLocked: boolean;
}

export const MAP_VIEW_MODES: readonly MapViewModeSpec[] = [
  { id: "north", rotationLocked: true },
  { id: "heading", rotationLocked: true },
];

/** Der Modus, in dem die App startet (gilt nur fuer die Sitzung). */
export const DEFAULT_MAP_VIEW_MODE: MapViewMode = "north";

/** Naechster Modus in der Reihe; nach dem letzten wieder von vorn. */
export function nextMapViewMode(mode: MapViewMode): MapViewMode {
  const index = MAP_VIEW_MODES.findIndex((entry) => entry.id === mode);
  if (index < 0) return MAP_VIEW_MODES[0]?.id ?? DEFAULT_MAP_VIEW_MODE;
  return MAP_VIEW_MODES[(index + 1) % MAP_VIEW_MODES.length]?.id ?? DEFAULT_MAP_VIEW_MODE;
}

/** Der Modus-Eintrag zu einem Modus (Rotation-Sperre und dergleichen). */
export function mapViewModeSpec(mode: MapViewMode): MapViewModeSpec {
  // Die Liste ist konstant und nie leer; der Rueckfall haelt den Typ ruhig.
  return (
    MAP_VIEW_MODES.find((entry) => entry.id === mode) ??
    MAP_VIEW_MODES[0] ?? { id: DEFAULT_MAP_VIEW_MODE, rotationLocked: true }
  );
}
