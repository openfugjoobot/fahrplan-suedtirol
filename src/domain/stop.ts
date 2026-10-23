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

/** Gattung eines Steigs — abgeleitet aus dem EFA-`area`-Code. */
export type PlatformKind = "bus" | "train" | "cableway" | "walk" | "unknown";

/**
 * EFA kodiert die Gattung im `area`-Feld: 0–9 Bus, 40–49 Seilbahn,
 * 50–59 Zug, 90–99 Fußweg (siehe `efa/mappers/stopStructure`).
 */
export function platformKind(area: string | undefined | null): PlatformKind {
  // `Number("")` ist 0 — ein leerer Code darf nicht als Bus durchgehen.
  const raw = String(area ?? "").trim();
  if (raw === "") return "unknown";
  const value = Number(raw);
  if (!Number.isFinite(value)) return "unknown";
  if (value >= 90 && value <= 99) return "walk";
  if (value >= 50 && value <= 59) return "train";
  if (value >= 40 && value <= 49) return "cableway";
  if (value >= 0 && value <= 9) return "bus";
  return "unknown";
}

/**
 * Kürzel eines Steigs („C", „1"). EFA liefert bei Steigen ohne Namen einen
 * leeren String oder „-" — beides heisst: kein Name, nur der Punkt.
 */
export function platformLabel(name: string | undefined | null): string | null {
  const text = (name ?? "").trim();
  if (!text || text === "-") return null;
  return text;
}
