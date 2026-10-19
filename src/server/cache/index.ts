import { TtlCache } from "./store";

/**
 * One cache instance per server process. Next.js hot-reloads modules in dev,
 * so the instance is attached to globalThis to keep the SQLite handle stable.
 */
const globalForCache = globalThis as unknown as { __staCache?: TtlCache };

export const cache: TtlCache = globalForCache.__staCache ?? new TtlCache();
if (process.env.NODE_ENV !== "production") globalForCache.__staCache = cache;

export { TTL } from "./store";
