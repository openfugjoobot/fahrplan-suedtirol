import { randomBytes } from "node:crypto";
import {
  createRedis,
  parseRedisJson,
  redisConfigured,
} from "@/server/storage/redis";
import {
  emptyDay,
  type DayDoc,
  type StatsDelta,
} from "./types";

/*
  Ablage der Nutzungsstatistik.

  Auf Vercel gibt es keine gemeinsame Platte; alle Instanzen müssen dieselben
  Zähler sehen. Deshalb liegt pro Tag EIN JSON-Dokument in Upstash Redis,
  geschrieben über ein Lua-Skript (lesen, addieren, schreiben in einem Aufruf).
  Ohne Redis (Dev, Tests) gibt es einen Speicher-Store — der ist ausdrücklich
  flüchtig und nur für die Entwicklung gedacht.

  Die Statistik ist abschaltbar (`STATS_ENABLED=0`), dann wird nichts
  geschrieben und das Dashboard sagt das auch.
*/

export const STATS_PREFIX = "fahrplan:stats:v1";
export const STATS_DEFAULT_RETENTION_DAYS = 90;
const SALT_TTL_SECONDS = 48 * 60 * 60;

export function statsEnabled(): boolean {
  return process.env.STATS_ENABLED !== "0";
}

export function statsRetentionDays(): number {
  const raw = Number(process.env.STATS_RETENTION_DAYS);
  if (Number.isInteger(raw) && raw >= 7 && raw <= 3650) return raw;
  return STATS_DEFAULT_RETENTION_DAYS;
}

function retentionSeconds(): number {
  return statsRetentionDays() * 24 * 60 * 60;
}

export function dayKey(day: string): string {
  return `${STATS_PREFIX}:day:${day}`;
}

export function namesKey(): string {
  return `${STATS_PREFIX}:names`;
}

export function saltKey(day: string): string {
  return `${STATS_PREFIX}:salt:${day}`;
}

export function visitorsKey(day: string): string {
  return `${STATS_PREFIX}:visitors:${day}`;
}

export interface StatsStore {
  readonly backend: "redis" | "memory";
  readDay(day: string): Promise<DayDoc>;
  readDays(days: readonly string[]): Promise<DayDoc[]>;
  mergeDay(day: string, delta: StatsDelta): Promise<void>;
  readLabels(): Promise<Record<string, string>>;
  setLabels(labels: Record<string, string>): Promise<void>;
  /** Tages-Salz für den Besucher-Hash; wird nach 48 h nicht mehr erneuert. */
  readSalt(day: string): Promise<string>;
  addVisitors(day: string, digests: readonly string[]): Promise<void>;
  /** Ungefähre Zahl der Tagesbesucher, je Tag in derselben Reihenfolge. */
  visitors(days: readonly string[]): Promise<number[]>;
}

function normaliseDay(value: unknown): DayDoc {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<DayDoc>;
  const counters: Record<string, number> = {};
  const slots: Record<string, number> = {};
  for (const [key, count] of Object.entries(raw.c ?? {})) {
    if (typeof count === "number" && Number.isFinite(count) && count > 0) {
      counters[key] = count;
    }
  }
  for (const [key, count] of Object.entries(raw.s ?? {})) {
    if (typeof count === "number" && Number.isFinite(count) && count > 0) {
      slots[key] = count;
    }
  }
  return { v: 1, c: counters, s: slots };
}

function normaliseLabels(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, string> = {};
  for (const [key, label] of Object.entries(value as Record<string, unknown>)) {
    if (typeof label === "string" && label.length > 0) out[key] = label;
  }
  return out;
}

/** Nur die Methoden, die diese Ablage wirklich braucht. */
export interface StatsRedis {
  get<T = unknown>(key: string): Promise<T | null>;
  set(
    key: string,
    value: string,
    options?: { nx?: boolean; px?: number },
  ): Promise<unknown>;
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
  hset(key: string, values: Record<string, string>): Promise<unknown>;
  hgetall(key: string): Promise<Record<string, unknown> | null>;
  pfadd(key: string, ...elements: string[]): Promise<number>;
  pfcount(...keys: string[]): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

/*
  `cjson.encode` schreibt die Zähler als JSON-Objekt, `EX` hält die
  Aufbewahrungsfrist im selben Aufruf. Ein Lesen-Addieren-Schreiben über zwei
  Aufrufe würde bei parallelen Instanzen Zähler verlieren: beide lesen den
  alten Stand und die letzte Schreiberin gewinnt.

  ARGV[2] ist `StatsDelta` — `{ counters, slots }`. Die Feldnamen müssen zu
  `StatsDelta` passen; der Test liest sie aus diesem Skript.
*/
const MERGE_SCRIPT = `
local raw = redis.call('get', KEYS[1])
local doc = {v=1, c={}, s={}}
if raw then
  local ok, parsed = pcall(cjson.decode, raw)
  if ok and type(parsed) == 'table' then doc = parsed end
end
if type(doc.c) ~= 'table' then doc.c = {} end
if type(doc.s) ~= 'table' then doc.s = {} end
local delta = cjson.decode(ARGV[2])
for k, n in pairs(delta.counters) do
  doc.c[k] = (doc.c[k] or 0) + n
end
for k, n in pairs(delta.slots) do
  doc.s[k] = (doc.s[k] or 0) + n
end
doc.v = 1
redis.call('set', KEYS[1], cjson.encode(doc), 'EX', ARGV[1])
return 1
`;

export class RedisStatsStore implements StatsStore {
  readonly backend = "redis" as const;

  constructor(
    private readonly redis: StatsRedis = createRedis() as unknown as StatsRedis,
  ) {}

  async readDay(day: string): Promise<DayDoc> {
    return normaliseDay(parseRedisJson<unknown>(await this.redis.get(dayKey(day))));
  }

  async readDays(days: readonly string[]): Promise<DayDoc[]> {
    return Promise.all(days.map((day) => this.readDay(day)));
  }

  async mergeDay(day: string, delta: StatsDelta): Promise<void> {
    await this.redis.eval(
      MERGE_SCRIPT,
      [dayKey(day)],
      [String(retentionSeconds()), JSON.stringify(delta)],
    );
  }

  async readLabels(): Promise<Record<string, string>> {
    return normaliseLabels(await this.redis.hgetall(namesKey()));
  }

  async setLabels(labels: Record<string, string>): Promise<void> {
    const entries = Object.entries(labels);
    if (entries.length === 0) return;
    await this.redis.hset(namesKey(), Object.fromEntries(entries));
    await this.redis.expire(namesKey(), retentionSeconds());
  }

  async readSalt(day: string): Promise<string> {
    const existing = await this.redis.get<string>(saltKey(day));
    if (typeof existing === "string" && existing.length >= 32) return existing;
    const fresh = randomBytes(16).toString("hex");
    const stored = await this.redis.set(saltKey(day), fresh, {
      nx: true,
      px: SALT_TTL_SECONDS * 1000,
    });
    if (stored === "OK") return fresh;
    // Zwei Instanzen gleichzeitig: die andere war schneller, ihr Salz gilt.
    const parallel = await this.redis.get<string>(saltKey(day));
    return typeof parallel === "string" && parallel.length >= 32 ? parallel : fresh;
  }

  async addVisitors(day: string, digests: readonly string[]): Promise<void> {
    if (digests.length === 0) return;
    await this.redis.pfadd(visitorsKey(day), ...digests);
    await this.redis.expire(visitorsKey(day), retentionSeconds());
  }

  async visitors(days: readonly string[]): Promise<number[]> {
    return Promise.all(
      days.map(async (day) => {
        const count = await this.redis.pfcount(visitorsKey(day));
        return typeof count === "number" && Number.isFinite(count) ? count : 0;
      }),
    );
  }
}

/**
 * Nur für Dev und Tests. Bewusst flüchtig: ohne Redis gibt es keinen
 * gemeinsamen Stand zwischen Instanzen, und das Dashboard sagt das.
 */
export class MemoryStatsStore implements StatsStore {
  readonly backend = "memory" as const;
  private readonly days = new Map<string, DayDoc>();
  private labels: Record<string, string> = {};
  private readonly salts = new Map<string, string>();
  private readonly visitorSets = new Map<string, Set<string>>();

  async readDay(day: string): Promise<DayDoc> {
    const doc = this.days.get(day);
    return doc ? normaliseDay(doc) : emptyDay();
  }

  async readDays(days: readonly string[]): Promise<DayDoc[]> {
    return Promise.all(days.map((day) => this.readDay(day)));
  }

  async mergeDay(day: string, delta: StatsDelta): Promise<void> {
    const doc = this.days.get(day) ?? emptyDay();
    for (const [key, count] of Object.entries(delta.counters)) {
      doc.c[key] = (doc.c[key] ?? 0) + count;
    }
    for (const [key, count] of Object.entries(delta.slots)) {
      doc.s[key] = (doc.s[key] ?? 0) + count;
    }
    this.days.set(day, doc);
  }

  async readLabels(): Promise<Record<string, string>> {
    return { ...this.labels };
  }

  async setLabels(labels: Record<string, string>): Promise<void> {
    this.labels = { ...this.labels, ...labels };
  }

  async readSalt(day: string): Promise<string> {
    const existing = this.salts.get(day);
    if (existing) return existing;
    const fresh = randomBytes(16).toString("hex");
    this.salts.set(day, fresh);
    return fresh;
  }

  async addVisitors(day: string, digests: readonly string[]): Promise<void> {
    const set = this.visitorSets.get(day) ?? new Set<string>();
    for (const digest of digests) set.add(digest);
    this.visitorSets.set(day, set);
  }

  async visitors(days: readonly string[]): Promise<number[]> {
    return days.map((day) => this.visitorSets.get(day)?.size ?? 0);
  }
}

const globalForStats = globalThis as unknown as { __fpStatsStore?: StatsStore };

/** Eine Ablage je Prozess; Tests setzen sie über `resetStatsStore` zurück. */
export function createStatsStore(): StatsStore {
  if (globalForStats.__fpStatsStore) return globalForStats.__fpStatsStore;
  const store: StatsStore = redisConfigured()
    ? new RedisStatsStore()
    : new MemoryStatsStore();
  globalForStats.__fpStatsStore = store;
  return store;
}

/** Nur für Tests: die zwischengespeicherte Ablage vergessen. */
export function resetStatsStore(): void {
  delete globalForStats.__fpStatsStore;
}

export function statsBackend(): StatsStore["backend"] {
  return createStatsStore().backend;
}
