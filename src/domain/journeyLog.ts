import type { CompanionEvent, CompanionLeg, CompanionPlan } from "./companion";
import { motKindForLeg } from "./motKind";

/**
 * Fahrtenbuch: die lokale Bilanz abgeschlossener Fahrten aus dem
 * Fahrtbegleiter. Reine Regeln — keine Uhr, kein `fetch`, kein React und
 * keine eigenen Ortsnamen (Start/Ziel kommen aus dem EFA-Plan).
 */
export type JourneyKind = "train" | "bus" | "cableway" | "walk";

/*
  Reihenfolge der Anzeige — nach Logik gruppiert:
  1. Level-Abzeichen (Fahrten, Linien, Serie, Wochenende)
  2. Fahrverhalten (Umstieg, Hin- und Rueckfahrt)
  3. Verkehrsmittel (Zug, Bus, Seilbahn, alle zusammen)
*/
export const BADGE_IDS = [
  "trips",
  "lines",
  "streak",
  "weekend",
  "transfer",
  "roundTrip",
  "train",
  "bus",
  "cableway",
  "allModes",
] as const;

export type BadgeId = (typeof BADGE_IDS)[number];

/** Abzeichen mit aufsteigenden Levels und ihren Schwellen. */
export const BADGE_LEVELS = {
  trips: [1, 5, 10, 25, 50],
  lines: [5, 10, 25, 50],
  streak: [3, 7, 14, 30],
  weekend: [1, 3, 5, 10],
} as const satisfies Partial<Record<BadgeId, readonly number[]>>;

export type LevelBadgeId = keyof typeof BADGE_LEVELS;

export function isLevelBadge(id: BadgeId): id is LevelBadgeId {
  return id in BADGE_LEVELS;
}

/** Alte Einzel-Abzeichen → jeweiliges Level-Abzeichen. */
export const LEGACY_BADGE_MAP: Readonly<Record<string, BadgeId>> = {
  first: "trips",
  five: "trips",
  ten: "trips",
  explorer: "lines",
  explorer10: "lines",
  streak3: "streak",
  streak7: "streak",
};

export type BadgeMetrics = Pick<
  JourneyLog,
  "totalTrips" | "lines" | "kinds" | "days" | "hasTransfer" | "entries"
>;

function levelMetric(id: LevelBadgeId, log: BadgeMetrics): number {
  switch (id) {
    case "trips":
      return log.totalTrips;
    case "lines":
      return log.lines.length;
    case "streak":
      return longestStreak(log.days);
    case "weekend":
      return weekendDays(log.days);
  }
}

function levelForThresholds(metric: number, thresholds: readonly number[]): number {
  let level = 0;
  for (const threshold of thresholds) {
    if (metric >= threshold) level += 1;
  }
  return level;
}

/** Aktuelle Stufe eines Level-Abzeichens (0 = noch nicht erreicht). */
export function badgeLevel(id: LevelBadgeId, log: BadgeMetrics): number {
  return levelForThresholds(levelMetric(id, log), BADGE_LEVELS[id]);
}

/** Naechste Schwelle eines Level-Abzeichens oder null auf der Maximalstufe. */
export function nextBadgeLevel(id: LevelBadgeId, log: BadgeMetrics): number | null {
  const metric = levelMetric(id, log);
  return BADGE_LEVELS[id].find((threshold) => metric < threshold) ?? null;
}

/**
 * Fortschritt eines Level-Abzeichens: gemessener Wert und naechste Schwelle.
 * `null` auf der Maximalstufe — dort gibt es kein naechstes Ziel, und der
 * Balken in der UI waere eine Luege.
 */
export function badgeProgress(
  id: LevelBadgeId,
  log: BadgeMetrics,
): { current: number; target: number } | null {
  const target = nextBadgeLevel(id, log);
  if (target === null) return null;
  return { current: levelMetric(id, log), target };
}

/** Stufen des Fahrten-Abzeichens: 1 → 5 → 10 → 25 → 50 Fahrten. */
export const TRIP_LEVELS = BADGE_LEVELS.trips;

/** Aktuelle Stufe des Fahrten-Abzeichens (0 = noch keine Fahrt). */
export function tripLevel(totalTrips: number): number {
  return levelForThresholds(totalTrips, TRIP_LEVELS);
}

/** Naechste Fahrten-Schwelle oder null, wenn die hoechste Stufe erreicht ist. */
export function nextTripLevel(totalTrips: number): number | null {
  return TRIP_LEVELS.find((threshold) => totalTrips < threshold) ?? null;
}

export interface JourneyEntry {
  /** EFA-Plan-Kennung: dieselbe Fahrt wird nur einmal eingetragen. */
  id: string;
  completedAt: number;
  /** Datum in Europe/Rome ("YYYY-MM-DD") fuer Serie und Anzeige. */
  day: string;
  origin: string;
  destination: string;
  /** Gefahrene Linien (ohne Fusswege), eindeutig in Reihenfolge. */
  lines: string[];
  /** Vorgekommene Verkehrsmittel (ohne Fusswege). */
  kinds: JourneyKind[];
  /** Anzahl der Fahretappen (ohne Fusswege) — fuer „Umstieg". */
  rides: number;
}

export interface JourneyLog {
  version: 1;
  totalTrips: number;
  /** Letzte Fahrten, neueste zuerst; der Rest bleibt in den Summen. */
  entries: JourneyEntry[];
  /** Eindeutige Tage mit mindestens einer Fahrt, aufsteigend. */
  days: string[];
  /** Eindeutige gefahrene Linien. */
  lines: string[];
  /** Eindeutige Verkehrsmittel. */
  kinds: JourneyKind[];
  hasTransfer: boolean;
  badges: BadgeId[];
  /** Zuletzt bei einer Fahrt neu freigeschaltete Abzeichen (fuer den Zielmoment). */
  lastUnlocked: { planId: string; badges: BadgeId[] } | null;
}

/** Obergrenzen, damit der localStorage-Wert nicht unbegrenzt waechst. */
export const JOURNEY_LIMITS = {
  entries: 30,
  days: 2000,
  lines: 500,
} as const;

export function emptyJourneyLog(): JourneyLog {
  return {
    version: 1,
    totalTrips: 0,
    entries: [],
    days: [],
    lines: [],
    kinds: [],
    hasTransfer: false,
    badges: [],
    lastUnlocked: null,
  };
}

/** EFA-Verkehrsmittel einer Etappe → Fahrtenbuch-Kategorie. */
export function journeyKindForLeg(leg: CompanionLeg): JourneyKind {
  if (leg.walk) return "walk";
  const kind = motKindForLeg(leg);
  if (kind === "walk") return "walk";
  if (kind === "train") return "train";
  if (kind === "cableway") return "cableway";
  // Bus und Ersatzbus (EFA-Liniencode 17) zaehlen beide als Bus.
  return "bus";
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

/**
 * Darf diese Ankunft ins Fahrtenbuch? GPS-first: Lag eine Position vor und
 * sind die Zielkoordinaten bekannt, muss die Ankunft per Naehe zum Zielhalt
 * bestaetigt sein (`verified`). Fehlt GPS oder die Koordinaten, bleibt der
 * Zeit-/manuelle Weg als Fallback — sonst waere das Fahrtenbuch ohne Ortung
 * unbenutzbar.
 */
export function arrivalAllowsJourney(events: readonly CompanionEvent[]): boolean {
  const arrival = [...events].reverse().find((event) => event.kind === "arrived");
  if (!arrival) return true;
  const gps = arrival.data.gps === 1;
  const coords = arrival.data.coords === 1;
  if (!gps || !coords) return true;
  return arrival.data.verified === 1;
}

/** Abgeschlossene Fahrt → Fahrtenbuch-Eintrag. */
export function journeyEntryFromPlan(
  plan: CompanionPlan,
  options: { completedAt: number; day: string },
): JourneyEntry {
  const rides = plan.legs.filter((leg) => journeyKindForLeg(leg) !== "walk");
  return {
    id: plan.id,
    completedAt: options.completedAt,
    day: options.day,
    origin: plan.origin.name,
    destination: plan.destination.name,
    lines: unique(
      rides.map((leg) => leg.line).filter((line) => line.trim() !== ""),
    ),
    kinds: unique(rides.map(journeyKindForLeg)),
    rides: rides.length,
  };
}

/**
 * Einen falsch eingetragenen Eintrag entfernen und die Bilanz daraus neu
 * aufbauen: Summen, Linien, Verkehrsmittel, Tage und Abzeichen (gemeldet
 * 19.12.: zwei Fahrten eingetragen, obwohl nur eine gefahren).
 */
export function removeJourneyEntry(
  log: JourneyLog,
  entryId: string,
): JourneyLog {
  if (!log.entries.some((entry) => entry.id === entryId)) return log;
  const entries = log.entries.filter((entry) => entry.id !== entryId);
  const totalTrips = Math.max(0, log.totalTrips - 1);
  const days = unique(entries.map((entry) => entry.day)).sort();
  const lines = unique(entries.flatMap((entry) => entry.lines));
  const kinds = unique(entries.flatMap((entry) => entry.kinds));
  const hasTransfer = entries.some((entry) => entry.rides > 1);
  const base: JourneyLog = {
    version: 1,
    totalTrips,
    entries,
    days,
    lines,
    kinds,
    hasTransfer,
    badges: log.badges,
    lastUnlocked: null,
  };
  return { ...base, badges: earnedBadges(base) };
}

/** "YYYY-MM-DD" → Tagesnummer (UTC-basiert, frei von Zeitzonenverschiebung). */
function dayNumber(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const value = Date.UTC(year, month - 1, date);
  if (!Number.isFinite(value)) return null;
  const check = new Date(value);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== date
  ) {
    return null;
  }
  return Math.round(value / 86_400_000);
}

/** Laengste Serie aufeinanderfolgender Tage mit Fahrt. */
export function longestStreak(days: readonly string[]): number {
  const numbers = unique(
    days.map(dayNumber).filter((value): value is number => value !== null),
  ).sort((a, b) => a - b);
  let best = 0;
  let current = 0;
  let previous: number | null = null;
  for (const value of numbers) {
    current = previous !== null && value === previous + 1 ? current + 1 : 1;
    if (current > best) best = current;
    previous = value;
  }
  return best;
}

/**
 * Laufende Serie bis heute. War heute noch keine Fahrt, zaehlt die Serie bis
 * gestern weiter — sie soll morgens nicht schon gerissen aussehen.
 */
export function currentStreak(days: readonly string[], today: string): number {
  const todayNumber = dayNumber(today);
  if (todayNumber === null) return 0;
  const set = new Set(
    days.map(dayNumber).filter((value): value is number => value !== null),
  );
  let cursor = set.has(todayNumber) ? todayNumber : todayNumber - 1;
  let count = 0;
  while (set.has(cursor)) {
    count += 1;
    cursor -= 1;
  }
  return count;
}

/** Samstag oder Sonntag (Datumsteil "YYYY-MM-DD")? */
function isWeekendDay(day: string): boolean {
  const number = dayNumber(day);
  if (number === null) return false;
  // Tag 0 = 01.01.1970 (Donnerstag) → 4; 0 = Sonntag, 6 = Samstag.
  const weekday = (((number + 4) % 7) + 7) % 7;
  return weekday === 0 || weekday === 6;
}

function weekendDays(days: readonly string[]): number {
  return days.filter(isWeekendDay).length;
}

/** Alle Abzeichen, deren Bedingung die Bilanz erfuellt. */
export function earnedBadges(log: BadgeMetrics): BadgeId[] {
  const has = (id: BadgeId): boolean => {
    if (isLevelBadge(id)) return badgeLevel(id, log) >= 1;
    switch (id) {
      case "transfer":
        return log.hasTransfer;
      case "train":
        return log.kinds.includes("train");
      case "bus":
        return log.kinds.includes("bus");
      case "cableway":
        return log.kinds.includes("cableway");
      case "allModes":
        return (
          log.kinds.includes("train") &&
          log.kinds.includes("bus") &&
          log.kinds.includes("cableway")
        );
      case "roundTrip":
        return log.entries.some((entry) =>
          log.entries.some(
            (other) =>
              other.id !== entry.id &&
              other.day === entry.day &&
              other.origin === entry.destination &&
              other.destination === entry.origin,
          ),
        );
    }
  };
  return BADGE_IDS.filter(has);
}

/**
 * Eine Fahrt eintragen. Gibt die neue Bilanz und die dabei neu
 * freigeschalteten Abzeichen zurueck; doppelte Fahrt-Kennungen aendern nichts.
 */
export function recordJourney(
  log: JourneyLog,
  entry: JourneyEntry,
): { log: JourneyLog; unlocked: BadgeId[] } {
  if (log.entries.some((existing) => existing.id === entry.id)) {
    return { log, unlocked: [] };
  }

  const totalTrips = log.totalTrips + 1;
  const days = unique([...log.days, entry.day]).sort().slice(-JOURNEY_LIMITS.days);
  const lines = unique([...log.lines, ...entry.lines]).slice(-JOURNEY_LIMITS.lines);
  const kinds = unique([...log.kinds, ...entry.kinds]);
  const hasTransfer = log.hasTransfer || entry.rides > 1;
  const entries = [entry, ...log.entries].slice(0, JOURNEY_LIMITS.entries);
  const base: JourneyLog = {
    version: 1,
    totalTrips,
    entries,
    days,
    lines,
    kinds,
    hasTransfer,
    badges: log.badges,
    lastUnlocked: null,
  };

  const newlyEarned = earnedBadges(base).filter((id) => !log.badges.includes(id));
  const levelUp = (id: LevelBadgeId) =>
    badgeLevel(id, base) > badgeLevel(id, log);
  const unlocked = BADGE_IDS.filter(
    (id) =>
      newlyEarned.includes(id) || (isLevelBadge(id) && levelUp(id)),
  );
  const badgeSet = new Set<BadgeId>([...log.badges, ...unlocked]);
  const badges = BADGE_IDS.filter((id) => badgeSet.has(id));
  const next: JourneyLog = {
    ...base,
    badges,
    lastUnlocked: unlocked.length > 0 ? { planId: entry.id, badges: unlocked } : null,
  };
  return { log: next, unlocked };
}
