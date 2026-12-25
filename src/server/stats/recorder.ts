import { after } from "next/server";
import { createStatsStore, statsEnabled, type StatsStore } from "./store";
import { dayInRome, slotInRome } from "./time";
import { cleanLabel, counterId, type StatsDelta, type StatsKind } from "./types";

/*
  Puffer zwischen Anfrage und Redis.

  Auf Vercel würde ein Schreibvorgang je Anfrage die Upstash-Kommandoquote
  auffressen — die App fragt im Minutentakt nach Abfahrten, Meldungen und der
  Karte. Deshalb sammelt jede Instanz im Speicher und schreibt gebündelt: nach
  `STATS_FLUSH_EVENTS` Ereignissen oder `STATS_FLUSH_MS` Millisekunden,
  angestoßen über Nexts `after()` (läuft nach der Antwort, verlängert sie
  nicht).

  Der Puffer ist ausdrücklich best effort: geht eine Instanz dazwischen
  verloren, fehlt höchstens ein Fenster. Eine Statistik darf niemals eine
  Anfrage scheitern lassen — deshalb schluckt der Flush seine Fehler.
*/

interface PendingDay {
  counters: Map<string, number>;
  slots: Map<string, number>;
  visitors: Set<string>;
}

interface PendingState {
  days: Map<string, PendingDay>;
  labels: Map<string, string>;
  lastFlushAt: number;
  flushing: Promise<void> | null;
}

function flushMs(): number {
  const raw = Number(process.env.STATS_FLUSH_MS);
  return Number.isInteger(raw) && raw >= 1000 && raw <= 600_000 ? raw : 30_000;
}

function flushEvents(): number {
  const raw = Number(process.env.STATS_FLUSH_EVENTS);
  return Number.isInteger(raw) && raw >= 1 && raw <= 10_000 ? raw : 40;
}

const globalForStats = globalThis as unknown as { __fpStatsPending?: PendingState };

function state(): PendingState {
  const existing = globalForStats.__fpStatsPending;
  if (existing) return existing;
  const fresh: PendingState = {
    days: new Map(),
    labels: new Map(),
    lastFlushAt: 0,
    flushing: null,
  };
  globalForStats.__fpStatsPending = fresh;
  return fresh;
}

function bucketFor(day: string): PendingDay {
  const current = state();
  const existing = current.days.get(day);
  if (existing) return existing;
  const fresh: PendingDay = {
    counters: new Map(),
    slots: new Map(),
    visitors: new Set(),
  };
  current.days.set(day, fresh);
  return fresh;
}

/** Einen Zähler erhöhen. Ungültige Schlüssel werden still verworfen. */
export function record(kind: StatsKind, key: string, label?: string | null): void {
  if (!statsEnabled()) return;
  const id = counterId(kind, key);
  if (!id) return;
  const bucket = bucketFor(dayInRome());
  bucket.counters.set(id, (bucket.counters.get(id) ?? 0) + 1);
  if (label) {
    const cleaned = cleanLabel(label);
    if (cleaned) state().labels.set(id, cleaned);
  }
}

/** Eine Nutzung im Wochentag×Stunde-Raster vermerken. */
export function recordSlot(): void {
  if (!statsEnabled()) return;
  const bucket = bucketFor(dayInRome());
  const slot = slotInRome();
  bucket.slots.set(slot, (bucket.slots.get(slot) ?? 0) + 1);
}

/**
 * Besucher-Digest (kein Personenbezug, siehe `visitors.ts`) in den Puffer.
 * Gezählt wird ausschließlich über den HyperLogLog — der Digest selbst wird
 * nie einzeln gespeichert.
 */
export function recordVisitor(digest: string): void {
  if (!statsEnabled()) return;
  if (!/^[0-9a-f]{16,64}$/.test(digest)) return;
  bucketFor(dayInRome()).visitors.add(digest);
}

function toDelta(bucket: PendingDay): StatsDelta {
  return {
    counters: Object.fromEntries(bucket.counters),
    slots: Object.fromEntries(bucket.slots),
  };
}

/** Ereignisse im Puffer (ohne Besucher-Digests). */
export function pendingEvents(): number {
  let total = 0;
  for (const bucket of state().days.values()) {
    for (const count of bucket.counters.values()) total += count;
    for (const count of bucket.slots.values()) total += count;
  }
  return total;
}

/**
 * Puffer sofort schreiben. Wird auch vom Dashboard aufgerufen, damit der
 * eigene Stand sichtbar ist; andere Instanzen schreiben beim nächsten Takt.
 */
export async function flushStats(store?: StatsStore): Promise<void> {
  const current = state();
  if (current.flushing) return current.flushing;
  if (current.days.size === 0 && current.labels.size === 0) return;

  const days = current.days;
  const labels = current.labels;
  current.days = new Map();
  current.labels = new Map();
  current.lastFlushAt = Date.now();

  const run = (async () => {
    const target = store ?? createStatsStore();
    for (const [day, bucket] of days) {
      const delta = toDelta(bucket);
      if (Object.keys(delta.counters).length > 0 || Object.keys(delta.slots).length > 0) {
        await target.mergeDay(day, delta);
      }
      if (bucket.visitors.size > 0) {
        await target.addVisitors(day, [...bucket.visitors]);
      }
    }
    if (labels.size > 0) {
      await target.setLabels(Object.fromEntries(labels));
    }
  })().finally(() => {
    current.flushing = null;
  });

  current.flushing = run;
  return run;
}

/** Schreiben, wenn ein Schwellwert erreicht ist. */
export async function maybeFlush(): Promise<void> {
  const current = state();
  if (current.flushing) return;
  const events = pendingEvents();
  if (events === 0 && current.labels.size === 0) return;
  const due =
    events >= flushEvents() || Date.now() - current.lastFlushAt >= flushMs();
  if (!due) return;
  await flushStats();
}

/**
 * Flush nach der Antwort einplanen. Außerhalb eines Requests (Tests, Build)
 * wirft `after()`; das ist kein Fehler.
 */
export function scheduleAfterResponse(task: () => Promise<void>): void {
  if (!statsEnabled()) return;
  try {
    after(async () => {
      try {
        await task();
      } catch (error) {
        console.error("stats: flush failed", error);
      }
    });
  } catch {
    // Kein Request-Kontext: nichts einplanen.
  }
}

/** Nur für Tests. */
export function resetStats(): void {
  const current = state();
  current.days = new Map();
  current.labels = new Map();
  current.lastFlushAt = 0;
  current.flushing = null;
  delete globalForStats.__fpStatsPending;
}
