/*
  Die Form eines Statistik-Eintrags. Ein Zähler ist ein Paar aus Art und
  Schlüssel — mehr wird nicht gespeichert. Es gibt bewusst keine Zeile pro
  Anfrage, keinen Zeitstempel und keinen Freitext.
*/

export const STATS_KINDS = [
  "api",
  "api_err",
  "search",
  "stop",
  "option",
  "locale",
  "companion",
  "push",
  "device",
  "source",
] as const;

export type StatsKind = (typeof STATS_KINDS)[number];

/**
 * Schlüssel sind kurz und maschinell: Haltestellen-IDs, Routennamen,
 * `routeType=leasttime`, `from>to`. Länger als 120 Zeichen oder mit
 * Sonderzeichen wird verworfen — sonst könnte ein Aufrufer den Store mit
 * beliebigem Text füllen.
 */
const COUNTER_KEY = /^[A-Za-z0-9_.:+,>=[\]/-]{1,120}$/;
const LABEL_MAX = 120;

export function counterId(kind: StatsKind, key: string): string | null {
  if (!COUNTER_KEY.test(key)) return null;
  return `${kind}|${key}`;
}

export function parseCounterId(id: string): { kind: StatsKind; key: string } | null {
  const separator = id.indexOf("|");
  if (separator <= 0) return null;
  const kind = id.slice(0, separator);
  const key = id.slice(separator + 1);
  if (!(STATS_KINDS as readonly string[]).includes(kind)) return null;
  return { kind: kind as StatsKind, key };
}

/** Haltestellenname aus EFA — keine Zeilenumbrüche, keine Steuerzeichen. */
export function cleanLabel(label: string): string | null {
  const cleaned = label.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, LABEL_MAX);
}

export interface StatsDelta {
  /** `art|schlüssel` → Anzahl. */
  counters: Record<string, number>;
  /** `Mo-07` → Anzahl. */
  slots: Record<string, number>;
}

/** Ein Tagesdokument, wie es in Redis liegt (ein Schlüssel je Tag). */
export interface DayDoc {
  v: 1;
  c: Record<string, number>;
  s: Record<string, number>;
}

export function emptyDay(): DayDoc {
  return { v: 1, c: {}, s: {} };
}

export function isEmptyDelta(delta: StatsDelta): boolean {
  return Object.keys(delta.counters).length === 0 && Object.keys(delta.slots).length === 0;
}
