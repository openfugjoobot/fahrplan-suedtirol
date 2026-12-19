import { Redis } from "@upstash/redis";

/**
 * Upstash Redis (Vercel Marketplace) traegt Push-Abos, Meldungsstand und
 * aktive Fahrtbegleiter. Vorher lag das in einem Vercel-Blob; der Minutentakt
 * des Begleiters hatte dessen Hobby-Limit an Advanced Operations nach einem
 * Tag aufgebraucht, der Store war gesperrt und /api/push antwortete mit 500.
 *
 * `Redis.fromEnv()` liest UPSTASH_REDIS_REST_URL/TOKEN und die
 * KV_REST_API_URL/TOKEN-Namen der Vercel-Integration.
 */
export interface RedisLike {
  get<T = unknown>(key: string): Promise<T | null>;
  set(
    key: string,
    value: string,
    options?: { nx?: boolean; px?: number },
  ): Promise<unknown>;
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
}

export function redisConfigured(): boolean {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return Boolean(url && token);
}

export function createRedis(): RedisLike {
  return Redis.fromEnv() as unknown as RedisLike;
}

/**
 * Upstash liefert JSON-Strings automatisch deserialisiert; Tests und aeltere
 * Werte koennen aber auch rohe Strings liefern. Beides wird akzeptiert.
 */
export function parseRedisJson<T>(value: unknown): T | null {
  if (value == null) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
  return value as T;
}
