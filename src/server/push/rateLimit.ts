import { createRedis, redisConfigured } from "@/server/storage/redis";

/*
  Einfaches Zaehl-Limit fuer die Geraete-Routen (ADR 0003: „Rate-Limit auf
  Registrierung und Token-Aenderung“).

  In Vercel laeuft jeder Aufruf in einer eigenen Instanz; ein Zaehler im
  Speicher waere dort wirkungslos. Mit Redis ist es ein INCR mit Ablauf, ohne
  Redis bleibt es ein Notbehelf fuer den lokalen Betrieb — dokumentiert, nicht
  heimlich.
*/

const PREFIX = "fahrplan:ratelimit:";

const memory = new Map<string, { count: number; resetAt: number }>();

/** `true` heißt: noch im Limit. */
export async function consume(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (redisConfigured()) {
    try {
      const redis = createRedis();
      const redisKey = `${PREFIX}${key}`;
      const count = Number(
        await redis.eval(
          'local n = redis.call("incr", KEYS[1]) if n == 1 then redis.call("pexpire", KEYS[1], ARGV[1]) end return n',
          [redisKey],
          [String(windowMs)],
        ),
      );
      return Number.isFinite(count) ? count <= limit : true;
    } catch {
      // Redis weg: lieber durchlassen als die Registrierung blockieren.
      return true;
    }
  }

  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

/** Nur fuer Tests: Zaehler zuruecksetzen. */
export function resetRateLimits(): void {
  memory.clear();
}
