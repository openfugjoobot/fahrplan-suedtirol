import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";

export interface CacheStoreOptions {
  /** ":memory:" for tests, a file path in production. */
  path?: string;
  now?: () => number;
}

/**
 * TTL cache over SQLite. Survives restarts (unlike the prototype's Map) and
 * collapses concurrent misses for the same key into one upstream call.
 */
/**
 * Nach so vielen Schreibvorgängen werden abgelaufene Zeilen entfernt.
 *
 * Vorher geschah das nur beim Lesen desselben Schlüssels. Ein Eintrag, den
 * niemand erneut anfragt, wurde damit nie gelöscht: die Datei wuchs monoton.
 * In einem Entwicklungsstand lag sie bei 156 MB, zu 100 % aus abgelaufenen
 * Zeilen (der älteste fünf Tage alt). Deshalb jetzt beim Schreiben aufräumen.
 */
const PRUNE_EVERY = 100;

export class TtlCache {
  private readonly db: Database.Database;
  private readonly now: () => number;
  private readonly inflight = new Map<string, Promise<unknown>>();
  private writesSincePrune = 0;

  constructor(options: CacheStoreOptions = {}) {
    /*
      Auf Vercel gibt es keine gemeinsame Platte zwischen den Instanzen: jede
      Funktion hätte ihre eigene Datei. Dort deshalb im Speicher cachen (der
      Cache ist eine Beschleunigung, keine Datenquelle).
    */
    const path =
      options.path ??
      process.env.CACHE_DB_PATH ??
      (process.env.VERCEL ? ":memory:" : "./data/cache.db");
    // Beim Next-Build werden die API-Routen einmal ausgeführt; dabei prallen
    // mehrere SQLite-Handles auf dieselbe Datei (SQLITE_BUSY / SHM-Fehler).
    // Im Build gibt es keinen Nutzen vom Cache — dort im Speicher arbeiten.
    const isBuild = process.env.NEXT_PHASE === "phase-production-build";
    const resolved = isBuild ? ":memory:" : path;
    // the build step imports routes before the data directory exists
    if (resolved !== ":memory:") mkdirSync(dirname(resolved), { recursive: true });
    this.db = new Database(resolved, { timeout: 5000 });
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("wal_autocheckpoint = 1000");
    /*
      `auto_vacuum` gilt nur fuer neu angelegte Datenbanken; bei einer
      bestehenden Datei bewirkt der Pragma nichts, bis einmal `VACUUM` laeuft.
      Fuer frische Deployments gibt es SQLite damit die freigewordenen Seiten
      beim Aufraeumen zurueck. Bestehende Dateien bleiben gross, wachsen aber
      nicht weiter.
    */
    this.db.pragma("auto_vacuum = INCREMENTAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cache_entries (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS cache_entries_expires ON cache_entries (expires_at);
    `);
    this.now = options.now ?? (() => Date.now());
  }

  get<T>(key: string): T | null {
    const row = this.db
      .prepare("SELECT value, expires_at FROM cache_entries WHERE key = ?")
      .get(key) as { value: string; expires_at: number } | undefined;
    if (!row) return null;
    if (row.expires_at <= this.now()) {
      this.db.prepare("DELETE FROM cache_entries WHERE key = ?").run(key);
      return null;
    }
    try {
      return JSON.parse(row.value) as T;
    } catch {
      // Defekter Eintrag darf nicht die ganze Route scheitern lassen.
      this.db.prepare("DELETE FROM cache_entries WHERE key = ?").run(key);
      return null;
    }
  }

  set<T>(key: string, value: T, ttlSec: number): void {
    this.db
      .prepare(
        `INSERT INTO cache_entries (key, value, expires_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at`,
      )
      .run(key, JSON.stringify(value), this.now() + ttlSec * 1000);
    this.writesSincePrune += 1;
    if (this.writesSincePrune >= PRUNE_EVERY) this.pruneExpired();
  }

  /** Entfernt abgelaufene Zeilen; gibt zurueck, wie viele es waren. */
  pruneExpired(): number {
    const result = this.db
      .prepare("DELETE FROM cache_entries WHERE expires_at <= ?")
      .run(this.now());
    this.writesSincePrune = 0;
    return result.changes;
  }

  /** Zeilen in der Tabelle, abgelaufene eingeschlossen. Fuer Wartung und Tests. */
  count(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS n FROM cache_entries").get() as {
      n: number;
    };
    return row.n;
  }

  /**
   * Returns the cached value or computes it once. Concurrent callers with the
   * same key share the single in-flight promise.
   */
  async wrap<T>(key: string, ttlSec: number, compute: () => Promise<T>): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== null) return cached;

    const running = this.inflight.get(key);
    if (running) return running as Promise<T>;

    const promise = compute()
      .then((value) => {
        this.set(key, value, ttlSec);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    return promise;
  }

  ping(): void {
    this.db.prepare("SELECT 1").get();
  }

  clear(): void {
    this.inflight.clear();
    this.db.prepare("DELETE FROM cache_entries").run();
  }

  close(): void {
    this.db.close();
  }
}

export const TTL = {
  stops: 300,
  connections: 60,
  departures: 30,
  messages: 120,
  pins: 300,
  platforms: 3600,
  /** Fahrzeugpositionen: Client 30 s, Cache 4 s für gleichzeitige Aufrufe. */
  vehicles: 4,
} as const;
