import type { CompanionPlan } from "@/domain/companion";
import {
  BADGE_IDS,
  JOURNEY_LIMITS,
  LEGACY_BADGE_MAP,
  addJourneyCounts,
  emptyCounts,
  emptyJourneyLog,
  journeyEntryFromPlan,
  recordJourney,
  removeJourneyEntry,
  type BadgeId,
  type JourneyCounts,
  type JourneyEntry,
  type JourneyKind,
  type JourneyLog,
} from "@/domain/journeyLog";
import { STORAGE_KEYS, getStoredItem, setStoredItem } from "./storageKeys";
import { localNow } from "./zone";

/** Meldung fuer die UI, wenn sich das Fahrtenbuch geaendert hat. */
export const JOURNEY_CHANGE_EVENT = "fahrplan:journey-changed";

const KINDS = new Set<JourneyKind>(["train", "bus", "cableway", "walk"]);
const BADGES = new Set<BadgeId>(BADGE_IDS);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function strings(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    if (!out.includes(item)) out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

function counter(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : 0;
}

/** Zaehler aus den (gekappten) Eintraegen nachrechnen, aelteste zuerst. */
function derivedCounts(entries: readonly JourneyEntry[]): JourneyCounts {
  let counts = emptyCounts();
  const seen: JourneyEntry[] = [];
  for (const entry of [...entries].reverse()) {
    counts = addJourneyCounts(counts, seen, entry);
    seen.push(entry);
  }
  return counts;
}

function normaliseEntry(value: unknown): JourneyEntry | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<JourneyEntry>;
  if (typeof raw.id !== "string" || raw.id.trim() === "") return null;
  if (typeof raw.completedAt !== "number" || !Number.isFinite(raw.completedAt)) return null;
  if (typeof raw.day !== "string" || !DAY.test(raw.day)) return null;
  if (typeof raw.origin !== "string" || typeof raw.destination !== "string") return null;
  if (typeof raw.rides !== "number" || !Number.isFinite(raw.rides)) return null;
  const kinds = Array.isArray(raw.kinds)
    ? raw.kinds.filter((kind): kind is JourneyKind => KINDS.has(kind as JourneyKind))
    : [];
  return {
    id: raw.id,
    completedAt: raw.completedAt,
    day: raw.day,
    origin: raw.origin,
    destination: raw.destination,
    lines: strings(raw.lines, 100),
    kinds: [...new Set(kinds)],
    rides: Math.max(0, Math.floor(raw.rides)),
  };
}

function normalise(value: unknown): JourneyLog {
  if (!value || typeof value !== "object") return emptyJourneyLog();
  const raw = value as Partial<JourneyLog>;

  const totalTrips =
    typeof raw.totalTrips === "number" && Number.isFinite(raw.totalTrips)
      ? Math.max(0, Math.floor(raw.totalTrips))
      : 0;
  const entries = Array.isArray(raw.entries)
    ? raw.entries
        .map(normaliseEntry)
        .filter((entry): entry is JourneyEntry => entry !== null)
        .slice(0, JOURNEY_LIMITS.entries)
    : [];
  const days = strings(raw.days, JOURNEY_LIMITS.days)
    .filter((day) => DAY.test(day))
    .sort();
  const lines = strings(raw.lines, JOURNEY_LIMITS.lines);
  const kinds = Array.isArray(raw.kinds)
    ? [...new Set(raw.kinds.filter((kind): kind is JourneyKind => KINDS.has(kind as JourneyKind)))]
    : [];
  const rawBadges = Array.isArray(raw.badges) ? raw.badges : [];
  const migrated = rawBadges.map((id) =>
    typeof id === "string" && id in LEGACY_BADGE_MAP
      ? LEGACY_BADGE_MAP[id]
      : id,
  );
  const badgeSet = new Set(
    migrated.filter((id): id is BadgeId => BADGES.has(id as BadgeId)),
  );
  // Die konkrete Stufe ergibt sich aus der Bilanz (badgeLevel).
  const badges = BADGE_IDS.filter((id) => badgeSet.has(id));

  /*
    Zaehler: gespeicherte Werte gewinnen, nachgerechnet wird aus den
    Eintraegen und aus dem, was alte Staende (Version 1) sicher sagen —
    `hasTransfer`, die Verkehrsmittel-Liste. So startet ein migriertes
    Fahrtenbuch nicht bei null, obwohl die Fahrt schon passiert ist.
  */
  const stored = raw.counts;
  const derived = derivedCounts(entries);
  const minimum = emptyCounts();
  const hasTransfer = (value as { hasTransfer?: unknown }).hasTransfer === true;
  if (hasTransfer) minimum.transfer = 1;
  for (const kind of kinds) {
    if (kind === "train" || kind === "bus" || kind === "cableway") {
      minimum[kind] = Math.max(minimum[kind], 1);
    }
  }
  if (
    kinds.includes("train") &&
    kinds.includes("bus") &&
    kinds.includes("cableway")
  ) {
    minimum.allModes = 1;
  }
  const counts: JourneyCounts = {
    transfer: Math.max(counter(stored?.transfer), derived.transfer, minimum.transfer),
    roundTrip: Math.max(counter(stored?.roundTrip), derived.roundTrip, minimum.roundTrip),
    train: Math.max(counter(stored?.train), derived.train, minimum.train),
    bus: Math.max(counter(stored?.bus), derived.bus, minimum.bus),
    cableway: Math.max(counter(stored?.cableway), derived.cableway, minimum.cableway),
    allModes: Math.max(counter(stored?.allModes), derived.allModes, minimum.allModes),
  };

  let lastUnlocked: JourneyLog["lastUnlocked"] = null;
  if (raw.lastUnlocked && typeof raw.lastUnlocked === "object") {
    const planId = (raw.lastUnlocked as { planId?: unknown }).planId;
    const list = (raw.lastUnlocked as { badges?: unknown }).badges;
    if (typeof planId === "string" && Array.isArray(list)) {
      const unlocked = BADGE_IDS.filter((id) =>
        list.some((entry) => {
          const mapped =
            typeof entry === "string" && entry in LEGACY_BADGE_MAP
              ? LEGACY_BADGE_MAP[entry]
              : entry;
          return mapped === id;
        }),
      );
      if (unlocked.length > 0) lastUnlocked = { planId, badges: unlocked };
    }
  }

  return {
    version: 2,
    totalTrips: Math.max(totalTrips, entries.length),
    entries,
    days,
    lines,
    kinds,
    counts,
    badges,
    lastUnlocked,
  };
}

/** Fahrtenbuch aus localStorage lesen. Kaputte Werte werden verworfen. */
export function readJourneyLog(): JourneyLog {
  const text = getStoredItem(STORAGE_KEYS.journey);
  if (!text) return emptyJourneyLog();
  try {
    return normalise(JSON.parse(text));
  } catch {
    return emptyJourneyLog();
  }
}

export function writeJourneyLog(log: JourneyLog): void {
  try {
    setStoredItem(STORAGE_KEYS.journey, JSON.stringify(log));
  } catch {
    /* privater Modus oder voller Speicher */
  }
}

/**
 * Abgeschlossene Fahrt aufnehmen. `at` kommt von aussen, damit die
 * Tagesgrenze in Europe/Rome testbar bleibt. Doppelte Plan-Kennungen aendern
 * nichts und loesen kein Event aus.
 */
export function recordJourneyPlan(
  plan: CompanionPlan,
  at: number = Date.now(),
): { log: JourneyLog; unlocked: BadgeId[] } {
  const current = readJourneyLog();
  const entry = journeyEntryFromPlan(plan, {
    completedAt: at,
    day: localNow(new Date(at)).date,
  });
  const result = recordJourney(current, entry);
  if (result.log !== current) {
    writeJourneyLog(result.log);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(JOURNEY_CHANGE_EVENT));
    }
  }
  return result;
}

/** Einen Eintrag aus dem Fahrtenbuch entfernen (Bilanz wird neu berechnet). */
export function removeJourneyPlan(entryId: string): JourneyLog {
  const current = readJourneyLog();
  const next = removeJourneyEntry(current, entryId);
  if (next !== current) {
    writeJourneyLog(next);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(JOURNEY_CHANGE_EVENT));
    }
  }
  return next;
}
