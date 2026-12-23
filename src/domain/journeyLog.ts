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
  1. Stufen (Fahrten, Linien, Serie, Wochenende)
  2. Fahrverhalten (Umstieg, Hin- und Rueckfahrt)
  3. Verkehrsmittel (Zug, Bus, Seilbahn, alle zusammen)

  Jedes Abzeichen ist ein Zaehler-Abzeichen mit Stufen: es misst eine Anzahl
  und hat Schwellen (BADGE_STEPS). Auch Umstieg und Verkehrsmittel zaehlen
  Fahrten, nicht nur „einmal passiert" — sonst waere jede zweite Kachel nach
  der ersten Fahrt fertig und ohne Fortschritt. Ueber die letzte feste
  Schwelle hinaus verdoppeln sich die Schwellen, ein Abzeichen ist damit nie
  „fertig" (50 → 100 → 200 → 400 …).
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

/**
 * Feste Anfangsschwellen je Abzeichen (Stufe 1, 2, …). Ueber die letzte feste
 * Stufe hinaus verdoppelt sich die Schwelle immer weiter — 50 → 100 → 200 →
 * 400 … Abzeichen sind also unbegrenzt sammelbar, „fertig" ist keines.
 */
export const BADGE_STEPS = {
  trips: [1, 5, 10, 25, 50],
  lines: [5, 10, 25, 50],
  streak: [3, 7, 14, 30],
  weekend: [1, 3, 5, 10],
  transfer: [1, 3, 5, 10, 25],
  roundTrip: [1, 2, 5, 10],
  train: [1, 3, 5, 10, 25],
  bus: [1, 5, 10, 25, 50],
  cableway: [1, 2, 5, 10],
  allModes: [1, 2, 3, 5],
} as const satisfies Record<BadgeId, readonly number[]>;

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

/** Zaehler, die sich nicht aus der Bilanz ableiten lassen. */
export interface JourneyCounts {
  /** Fahrten mit mehr als einer Etappe (Umstieg). */
  transfer: number;
  /** Paare aus Hin- und Rueckfahrt am selben Tag. */
  roundTrip: number;
  /** Fahrten je Verkehrsmittel (ohne Fusswege). */
  train: number;
  bus: number;
  cableway: number;
  /** Fahrten, die Zug, Bus UND Seilbahn kombiniert haben. */
  allModes: number;
}

export function emptyCounts(): JourneyCounts {
  return {
    transfer: 0,
    roundTrip: 0,
    train: 0,
    bus: 0,
    cableway: 0,
    allModes: 0,
  };
}

export type BadgeMetrics = Pick<
  JourneyLog,
  "totalTrips" | "lines" | "days" | "counts"
>;

function levelMetric(id: BadgeId, log: BadgeMetrics): number {
  switch (id) {
    case "trips":
      return log.totalTrips;
    case "lines":
      return log.lines.length;
    case "streak":
      return longestStreak(log.days);
    case "weekend":
      return weekendDays(log.days);
    /*
      Die uebrigen sechs lesen ihren Zaehler: `counts` hat genau diese
      Schluessel, damit die Zuordnung nicht auseinanderlaufen kann.
    */
    default:
      return log.counts[id];
  }
}

/**
 * Erreichte Stufen fuer einen Messwert. Nach der letzten festen Schwelle
 * verdoppelt sich der Abstand: 50 → 100 → 200 → 400 …
 */
function levelsReached(metric: number, steps: readonly number[]): number {
  let level = 0;
  let last = 0;
  for (const step of steps) {
    last = step;
    if (metric >= step) level += 1;
    else return level;
  }
  if (last <= 0) return level;
  while (metric >= last * 2) {
    last *= 2;
    level += 1;
  }
  return level;
}

/** Naechste Schwelle fuer einen Messwert — nach den festen Stufen verdoppelt. */
function nextStep(metric: number, steps: readonly number[]): number {
  for (const step of steps) {
    if (metric < step) return step;
  }
  let last = steps[steps.length - 1] ?? 1;
  while (metric >= last) last *= 2;
  return last;
}

/** Schwelle der Stufe `level` (1-basiert); jenseits der festen Stufen verdoppelt. */
export function badgeThreshold(id: BadgeId, level: number): number {
  return badgeThresholdAt(BADGE_STEPS[id], level);
}

function badgeThresholdAt(steps: readonly number[], level: number): number {
  if (level <= 0) return 0;
  const fest = steps[level - 1];
  if (fest !== undefined) return fest;
  let step = steps[steps.length - 1] ?? 1;
  for (let index = steps.length; index < level; index += 1) step *= 2;
  return step;
}

/** Aktuelle Stufe eines Abzeichens (0 = noch nicht erreicht, sonst unbegrenzt). */
export function badgeLevel(id: BadgeId, log: BadgeMetrics): number {
  return levelsReached(levelMetric(id, log), BADGE_STEPS[id]);
}

/** Naechste Schwelle eines Abzeichens — es gibt immer eine. */
export function nextBadgeLevel(id: BadgeId, log: BadgeMetrics): number {
  return nextStep(levelMetric(id, log), BADGE_STEPS[id]);
}

/** Fortschritt eines Abzeichens: gemessener Wert und naechste Schwelle. */
export function badgeProgress(
  id: BadgeId,
  log: BadgeMetrics,
): { current: number; target: number } {
  return { current: levelMetric(id, log), target: nextBadgeLevel(id, log) };
}

/** Stufen des Fahrten-Abzeichens: 1 → 5 → 10 → 25 → 50 → 100 → … */
export const TRIP_LEVELS = BADGE_STEPS.trips;

/**
 * Schwellen des Gesamtlevels — die Summe der Stufen aller zehn Abzeichen.
 * Die Abstaende wachsen bis 44; danach geht es in Acht-Punkte-Schritten
 * weiter, damit das Gesamtlevel mit den Abzeichen unbegrenzt mitwaechst.
 */
export const OVERALL_LEVELS = [3, 7, 12, 18, 25, 31, 38, 44] as const;

/** Abstand der Gesamtlevel-Schwellen jenseits der letzten festen Schwelle. */
const OVERALL_STEP = 8;

/** Summe der Stufen aller Abzeichen. */
export function overallPoints(log: BadgeMetrics): number {
  return BADGE_IDS.reduce((sum, id) => sum + badgeLevel(id, log), 0);
}

/** Gesamtlevel aus der Summe aller Abzeichen-Stufen (0 = noch keine Stufe). */
export function overallLevel(log: BadgeMetrics): number {
  return overallLevelForPoints(overallPoints(log));
}

/** Gesamtlevel fuer einen Punktestand — ab 44 in Acht-Punkte-Schritten weiter. */
export function overallLevelForPoints(points: number): number {
  let level = 0;
  for (const step of OVERALL_LEVELS) {
    if (points >= step) level += 1;
  }
  const last = OVERALL_LEVELS[OVERALL_LEVELS.length - 1] ?? 0;
  if (last > 0 && points >= last) {
    level += Math.floor((points - last) / OVERALL_STEP);
  }
  return level;
}

/** Naechste Gesamtlevel-Schwelle — es gibt immer eine. */
export function nextOverallLevel(log: BadgeMetrics): number {
  const points = overallPoints(log);
  for (const step of OVERALL_LEVELS) {
    if (points < step) return step;
  }
  const last = OVERALL_LEVELS[OVERALL_LEVELS.length - 1] ?? 0;
  return last + (Math.floor((points - last) / OVERALL_STEP) + 1) * OVERALL_STEP;
}

/** Aktuelle Stufe des Fahrten-Abzeichens (0 = noch keine Fahrt). */
export function tripLevel(totalTrips: number): number {
  return levelsReached(totalTrips, TRIP_LEVELS);
}

/** Naechste Fahrten-Schwelle — nach 50 verdoppelt sie sich (100, 200, …). */
export function nextTripLevel(totalTrips: number): number {
  return nextStep(totalTrips, TRIP_LEVELS);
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
  version: 2;
  totalTrips: number;
  /** Letzte Fahrten, neueste zuerst; der Rest bleibt in den Summen. */
  entries: JourneyEntry[];
  /** Eindeutige Tage mit mindestens einer Fahrt, aufsteigend. */
  days: string[];
  /** Eindeutige gefahrene Linien. */
  lines: string[];
  /** Eindeutige Verkehrsmittel. */
  kinds: JourneyKind[];
  /**
   * Fortschreibende Zaehler fuer die Abzeichen. Sie wachsen mit jeder Fahrt
   * und sinken beim Entfernen wieder — `entries` ist gekappt, die Stufen
   * duerfen davon nicht abhaengen.
   */
  counts: JourneyCounts;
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
    version: 2,
    totalTrips: 0,
    entries: [],
    days: [],
    lines: [],
    kinds: [],
    counts: emptyCounts(),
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
 * Zaehler nach einer Fahrt fortschreiben. `entries` sind die bereits
 * eingetragenen Fahrten (ohne die neue) — daraus ergibt sich, wie viele
 * Rueckfahrt-Paare die neue Fahrt schliesst.
 */
export function addJourneyCounts(
  counts: JourneyCounts,
  entries: readonly JourneyEntry[],
  entry: JourneyEntry,
): JourneyCounts {
  const counterparts = entries.filter(
    (other) =>
      other.day === entry.day &&
      other.origin === entry.destination &&
      other.destination === entry.origin,
  ).length;
  const kinds = new Set(entry.kinds);
  return {
    transfer: counts.transfer + (entry.rides > 1 ? 1 : 0),
    roundTrip: counts.roundTrip + counterparts,
    train: counts.train + (kinds.has("train") ? 1 : 0),
    bus: counts.bus + (kinds.has("bus") ? 1 : 0),
    cableway: counts.cableway + (kinds.has("cableway") ? 1 : 0),
    allModes:
      counts.allModes +
      (kinds.has("train") && kinds.has("bus") && kinds.has("cableway") ? 1 : 0),
  };
}

/** Ruecknahme einer Fahrt: genau die Zaehler, die sie beigetragen hat. */
function removeEntryCounts(
  log: JourneyLog,
  entry: JourneyEntry,
  remaining: readonly JourneyEntry[],
): JourneyCounts {
  const counterparts = remaining.filter(
    (other) =>
      other.day === entry.day &&
      other.origin === entry.destination &&
      other.destination === entry.origin,
  ).length;
  const kinds = new Set(entry.kinds);
  const down = (value: number, by: number) => Math.max(0, value - by);
  return {
    transfer: down(log.counts.transfer, entry.rides > 1 ? 1 : 0),
    roundTrip: down(log.counts.roundTrip, counterparts),
    train: down(log.counts.train, kinds.has("train") ? 1 : 0),
    bus: down(log.counts.bus, kinds.has("bus") ? 1 : 0),
    cableway: down(log.counts.cableway, kinds.has("cableway") ? 1 : 0),
    allModes: down(
      log.counts.allModes,
      kinds.has("train") && kinds.has("bus") && kinds.has("cableway") ? 1 : 0,
    ),
  };
}

/**
 * Einen falsch eingetragenen Eintrag entfernen und die Bilanz daraus neu
 * aufbauen: Summen, Linien, Verkehrsmittel, Tage, Zaehler und Abzeichen
 * (gemeldet 19.12.: zwei Fahrten eingetragen, obwohl nur eine gefahren).
 */
export function removeJourneyEntry(
  log: JourneyLog,
  entryId: string,
): JourneyLog {
  const removed = log.entries.find((entry) => entry.id === entryId);
  if (!removed) return log;
  const entries = log.entries.filter((entry) => entry.id !== entryId);
  const base: JourneyLog = {
    version: 2,
    totalTrips: Math.max(0, log.totalTrips - 1),
    entries,
    days: unique(entries.map((entry) => entry.day)).sort(),
    lines: unique(entries.flatMap((entry) => entry.lines)),
    kinds: unique(entries.flatMap((entry) => entry.kinds)),
    counts: removeEntryCounts(log, removed, entries),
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

/** Alle Abzeichen, deren erste Stufe die Bilanz erfuellt. */
export function earnedBadges(log: BadgeMetrics): BadgeId[] {
  return BADGE_IDS.filter((id) => badgeLevel(id, log) >= 1);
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

  const entries = [entry, ...log.entries].slice(0, JOURNEY_LIMITS.entries);
  const base: JourneyLog = {
    version: 2,
    totalTrips: log.totalTrips + 1,
    entries,
    days: unique([...log.days, entry.day]).sort().slice(-JOURNEY_LIMITS.days),
    lines: unique([...log.lines, ...entry.lines]).slice(-JOURNEY_LIMITS.lines),
    kinds: unique([...log.kinds, ...entry.kinds]),
    counts: addJourneyCounts(log.counts, log.entries, entry),
    badges: log.badges,
    lastUnlocked: null,
  };

  // Neu erreichte Stufe (auch ein Level-Up zaehlt als neues Abzeichen).
  const unlocked = BADGE_IDS.filter(
    (id) => badgeLevel(id, base) > badgeLevel(id, log),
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
