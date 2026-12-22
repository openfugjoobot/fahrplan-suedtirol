import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Locale } from "@/i18n/config";
import type { CompanionPlan, CompanionState } from "@/domain/companion";
import {
  createRedis,
  parseRedisJson,
  redisConfigured,
  type RedisLike,
} from "@/server/storage/redis";

/**
 * Aktive Fahrtbegleiter, getrennt vom Meldungs-Store.
 *
 * Getrennt, weil der Meldungs-Versand alle 10 Minuten und der Begleiter jede
 * Minute laeuft: zwei Schreiber auf demselben JSON wuerden sich gegenseitig
 * ueberschreiben. Hier liegt je Push-Abo hoechstens EIN Begleiter.
 *
 * Datenschutz (ADR 0003, Nachtrag): gespeichert werden nur Halte, Zeiten,
 * Linien und der Zustand — kein Name, keine Position, keine Historie. Die
 * Fahrt verschwindet mit dem Fahrtende und spaetestens nach 24 Stunden.
 */
export const COMPANION_RETENTION_MS = 24 * 60 * 60 * 1000;
/** Nach dem Ziel bleibt der Eintrag noch kurz stehen („angekommen"). */
export const COMPANION_DONE_LINGER_MS = 15 * 60 * 1000;
/** Ein Lauf darf hoechstens so lange die Lease halten. */
export const COMPANION_LEASE_MS = 60 * 1000;

const REDIS_KEY = "fahrplan:companion:store";
const REDIS_LEASE_KEY = "fahrplan:companion:lease";

export interface StoredCompanion {
  plan: CompanionPlan;
  state: CompanionState;
  locale: Locale;
  createdAt: number;
  updatedAt: number;
  /** Letzte Meldung des Geraets (Phasenwechsel, Korrektur). */
  clientSeenAt: number;
  /** Letzte Auswertung durch den Server. */
  lastEvaluatedAt: number;
}

export interface CompanionStoreData {
  /** Schluessel ist der SHA-256 des Push-Endpunkts (siehe push/store). */
  journeys: Record<string, StoredCompanion>;
  /** Best-effort-Sperre gegen parallele Laeufe. */
  lease: { owner: string; until: number } | null;
}

export function emptyCompanionStore(): CompanionStoreData {
  return { journeys: {}, lease: null };
}

const PHASES = new Set([
  "before-boarding",
  "riding",
  "waiting-transfer",
  "done",
  "cancelled",
]);

function normaliseJourney(value: unknown): StoredCompanion | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<StoredCompanion>;
  const plan = raw.plan as CompanionPlan | undefined;
  const state = raw.state as CompanionState | undefined;
  if (!plan || !state) return null;
  if (typeof plan.id !== "string" || !Array.isArray(plan.legs) || plan.legs.length === 0) return null;
  if (state.planId !== plan.id) return null;
  if (!PHASES.has(String(state.phase))) return null;
  if (!plan.origin || typeof plan.origin.name !== "string") return null;
  if (!plan.destination || typeof plan.destination.name !== "string") return null;
  const locale: Locale = raw.locale === "it" || raw.locale === "en" ? raw.locale : "de";
  const sent =
    state.sent && typeof state.sent === "object"
      ? Object.fromEntries(
          Object.entries(state.sent).filter(([, at]) => typeof at === "number"),
        )
      : {};
  return {
    plan,
    state: {
      ...state,
      legIndex: Number.isInteger(state.legIndex) ? state.legIndex : 0,
      progressIndex: Number.isInteger(state.progressIndex) ? state.progressIndex : 0,
      sent,
      updatedAt: typeof state.updatedAt === "number" ? state.updatedAt : 0,
      revision: typeof state.revision === "number" ? state.revision : 0,
      lastFromDistanceM: null,
      lastToDistanceM: null,
      atToSince: null,
      missedAt: null,
    },
    locale,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : 0,
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : 0,
    clientSeenAt: typeof raw.clientSeenAt === "number" ? raw.clientSeenAt : 0,
    lastEvaluatedAt: typeof raw.lastEvaluatedAt === "number" ? raw.lastEvaluatedAt : 0,
  };
}

function normalise(value: unknown): CompanionStoreData {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<CompanionStoreData>;
  const journeys: Record<string, StoredCompanion> = {};
  if (raw.journeys && typeof raw.journeys === "object") {
    for (const [key, entry] of Object.entries(raw.journeys)) {
      const journey = normaliseJourney(entry);
      if (journey) journeys[key] = journey;
    }
  }
  const lease =
    raw.lease && typeof raw.lease.owner === "string" && typeof raw.lease.until === "number"
      ? { owner: raw.lease.owner, until: raw.lease.until }
      : null;
  return { journeys, lease };
}

export interface CompanionStore {
  read(): Promise<CompanionStoreData>;
  write(data: CompanionStoreData): Promise<void>;
  saveJourney(key: string, journey: StoredCompanion): Promise<void>;
  deleteJourney(key: string, planId?: string): Promise<void>;
  /** Best-effort-Lease. `false` heißt: ein anderer Lauf arbeitet gerade. */
  acquire(owner: string, now: number): Promise<boolean>;
  release(owner: string): Promise<void>;
}

abstract class BaseCompanionStore implements CompanionStore {
  abstract read(): Promise<CompanionStoreData>;
  abstract write(data: CompanionStoreData): Promise<void>;

  async saveJourney(key: string, journey: StoredCompanion): Promise<void> {
    const data = await this.read();
    data.journeys[key] = journey;
    await this.write(data);
  }

  async deleteJourney(key: string, planId?: string): Promise<void> {
    const data = await this.read();
    const journey = data.journeys[key];
    if (!journey) return;
    if (planId && journey.plan.id !== planId) return;
    delete data.journeys[key];
    await this.write(data);
  }

  async acquire(owner: string, now: number): Promise<boolean> {
    const data = await this.read();
    if (data.lease && data.lease.until > now && data.lease.owner !== owner) return false;
    data.lease = { owner, until: now + COMPANION_LEASE_MS };
    await this.write(data);
    return true;
  }

  async release(owner: string): Promise<void> {
    const data = await this.read();
    if (data.lease?.owner !== owner) return;
    data.lease = null;
    await this.write(data);
  }
}

/** Lokaler Betrieb (Dev, Docker): JSON auf der Platte. */
export class FileCompanionStore extends BaseCompanionStore {
  constructor(
    private readonly path = process.env.COMPANION_STORE_PATH ?? "./data/companion-store.json",
  ) {
    super();
  }

  async read(): Promise<CompanionStoreData> {
    try {
      return normalise(JSON.parse(await readFile(this.path, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyCompanionStore();
      if (error instanceof SyntaxError) return emptyCompanionStore();
      throw error;
    }
  }

  async write(data: CompanionStoreData): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(data), "utf8");
    await rename(tmp, this.path);
  }
}

/**
 * Vercel: ein JSON-Wert in Upstash Redis. Die Lease liegt in einem eigenen
 * Schluessel, damit sie atomar mit SET NX PX gesetzt und per Lua nur vom
 * Besitzer freigegeben wird — statt zweier Lese-/Schreibvorgaenge je Lauf.
 */
export class RedisCompanionStore extends BaseCompanionStore {
  constructor(private readonly redis: RedisLike = createRedis()) {
    super();
  }

  async read(): Promise<CompanionStoreData> {
    const raw = parseRedisJson<unknown>(await this.redis.get(REDIS_KEY));
    return normalise(raw);
  }

  async write(data: CompanionStoreData): Promise<void> {
    await this.redis.set(
      REDIS_KEY,
      JSON.stringify({ journeys: data.journeys }),
    );
  }

  override async acquire(owner: string, now: number): Promise<boolean> {
    // Die TTL setzt Redis selbst; `now` bleibt Teil der Schnittstelle.
    void now;
    const result = await this.redis.set(REDIS_LEASE_KEY, owner, {
      nx: true,
      px: COMPANION_LEASE_MS,
    });
    return result === "OK";
  }

  override async release(owner: string): Promise<void> {
    await this.redis.eval(
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end',
      [REDIS_LEASE_KEY],
      [owner],
    );
  }
}

export function createCompanionStore(): CompanionStore {
  if (redisConfigured()) return new RedisCompanionStore();
  return new FileCompanionStore();
}

export function companionKey(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex");
}

/** Nur fuer Tests und Aufrufer, die eine Lease-ID brauchen. */
export function newLeaseOwner(): string {
  return randomUUID();
}
