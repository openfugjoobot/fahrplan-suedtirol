/**
 * Zuletzt gelieferte Daten einer Karte.
 *
 * Warum: Beim Start kommt der erste Datenabruf oft an, bevor der Kartenaufbau
 * Quelle und Layer angelegt hat. Ein `setData` auf eine fehlende Quelle ist
 * wirkungslos, und ohne neuen Stand blieb die Karte leer (Fahrzeuge waren in
 * den Einstellungen an, aber unsichtbar; sie erschienen erst nach Aus/An,
 * gemeldet 12.11.).
 *
 * `apply` setzt live und merkt sich den Wert; `replay` zieht ihn nach, sobald
 * die Karte steht. Kein React darin — testbar ohne DOM.
 */
export interface LatestData<T> {
  /** Live setzen, wenn die Karte steht; immer merken. */
  push: (source: { setData: (data: T) => void } | undefined, data: T) => void;
  /** Den gemerkten Stand nachziehen (nach Stilwechsel oder Aufbau). */
  repeat: (source: { setData: (data: T) => void } | undefined) => void;
  /** Letzter Stand (fuer Tests und Diagnose). */
  value: () => T | null;
}

export function createLatestData<T>(): LatestData<T> {
  let current: T | null = null;
  return {
    push: (source, data) => {
      current = data;
      source?.setData(data);
    },
    repeat: (source) => {
      if (source && current !== null) source.setData(current);
    },
    value: () => current,
  };
}
