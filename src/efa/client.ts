import { EfaRejected, EfaTimeout, EfaUnavailable, type EfaResult, type EfaWarning } from "./errors";

const DEFAULT_BASE = process.env.EFA_BASE_URL ?? "https://efa.sta.bz.it/app";
const TIMEOUT_MS = 15_000;

/** Parameters every EFA endpoint expects. */
export function baseParams(): Record<string, unknown> {
  return {
    language: "de",
    outputFormat: "JSON",
    coordOutputFormat: "WGS84[DD.ddddd]",
    locationServerActive: 1,
    useRealtime: 1,
  };
}

function buildUrl(base: string, path: string, params: Record<string, unknown>): string {
  const url = new URL(`${base}/${path.replace(/^\//, "")}`);
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === "") continue;
    if (Array.isArray(value)) {
      for (const entry of value) url.searchParams.append(key, String(entry));
    } else {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/** EFA reports problems both as HTTP errors and inside a 200 body. */
function collectWarnings(body: unknown): EfaWarning[] {
  const list = (body as { itdMessageList?: unknown })?.itdMessageList;
  const entries = Array.isArray(list) ? list : list ? [list] : [];
  const out: EfaWarning[] = [];
  for (const entry of entries) {
    const item = entry as { code?: unknown; message?: unknown };
    if (typeof item?.message === "string" && item.message.trim()) {
      out.push({ code: String(item.code ?? ""), message: item.message });
    }
  }
  return out;
}

/**
 * Performs one EFA request with a timeout, one retry on transport failure and
 * normalised results. Callers never have to know how EFA encodes errors.
 */
export async function efaGet<T>(
  path: string,
  params: Record<string, unknown>,
  options: { base?: string; timeoutMs?: number } = {},
): Promise<EfaResult<T>> {
  const base = options.base ?? DEFAULT_BASE;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  const url = buildUrl(base, path, { ...baseParams(), ...params });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: { accept: "application/json" },
        cache: "no-store",
      });

      if (!response.ok) {
        return { ok: false, error: new EfaRejected(response.status) };
      }

      const text = await response.text();
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return { ok: false, error: new EfaUnavailable("Antwort war kein JSON") };
      }

      return { ok: true, data: body as T, warnings: collectWarnings(body) };
    } catch (error) {
      const isTimeout = error instanceof DOMException && error.name === "TimeoutError";
      /*
        Ein Timeout wird NICHT wiederholt. Die zweite Anfrage laeuft in
        dasselbe Loch und verdoppelt nur die Wartezeit — aus 15 s werden im
        Ausfall 30 s pro Anfrage, und der Nutzer sieht in dieser Zeit nichts.
        Wiederholt werden nur Transportfehler, die beim zweiten Versuch
        vorbeigehen koennen (DNS, abgebrochene Verbindung).
      */
      if (attempt === 1 || isTimeout) {
        return {
          ok: false,
          error: isTimeout ? new EfaTimeout(timeoutMs) : new EfaUnavailable(error),
        };
      }
      // one retry for transient DNS/socket failures
    }
  }

  return { ok: false, error: new EfaUnavailable() };
}
