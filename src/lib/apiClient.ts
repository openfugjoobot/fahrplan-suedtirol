import { DEFAULT_LOCALE, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";

/**
 * Der eine Weg, im Browser eine API-Route aufzurufen.
 *
 * Vorher stand derselbe Ablauf neunmal in `src/hooks/` (fetch, ok prüfen, JSON
 * lesen, Fehler werfen), und zwar mit drei verschiedenen Fehlerpolitiken: mal
 * wurde geworfen, mal `[]` zurückgegeben, mal ein leeres Ergebnis gebaut. Ein
 * Fehler, der die Anzeige betrifft, soll außerdem in der Sprache des Nutzers
 * stehen — die Meldung kommt vom Server (`upstreamError`/`validationError`),
 * und nur wenn er keine schickt, greift der Katalog hier.
 *
 * Bewusst nicht enthalten: Anfragen, die einen Fehler *erwarten* (React Query
 * mit `retry`, Abbruch beim Ansichtswechsel). Die werfen weiterhin und werden
 * am Aufrufer behandelt — `apiGet` reicht einen `AbortError` unverändert durch.
 */

/** Fehler einer API-Anfrage: Status, Server-Code und ein lesbarer Text. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** Wert eines Suchparameters. `undefined`/`null` fallen weg, `""` bleibt. */
type ParamValue = string | number | null | undefined;

export interface ApiOptions {
  /**
   * Sprache der Rückfallmeldung. Ohne Angabe aus der Adresse bzw. Englisch —
   * die Aufrufer haben die Sprache ohnehin im Kontext (`useLocale`).
   */
  locale?: Locale;
  /** Katalogschlüssel für den Fall, dass der Server keine Meldung schickt. */
  errorKey?: MessageKey;
  /** Für Abbrüche beim Ansichtswechsel (`useTripRun`). */
  signal?: AbortSignal;
  /** `no-store` für Werte, die keine Sekunde gelten dürfen (Fahrzeugpositionen). */
  cache?: RequestCache;
}

function searchOf(params?: URLSearchParams | Record<string, ParamValue>): string {
  if (!params) return "";
  if (params instanceof URLSearchParams) return params.toString();
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    search.set(key, String(value));
  }
  return search.toString();
}

function message(locale: Locale, key: MessageKey): string {
  return getMessages(locale)[key];
}

/** Abbruch ist kein Fehler: die Ansicht hat gewechselt. */
function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Fehlerkörper lesen, ohne daran zu scheitern. Eine 502 vom Proxy hat kein
 * JSON — dann gilt der Katalogtext.
 */
async function errorBody(response: Response): Promise<{ message?: string; code?: string } | null> {
  try {
    return (await response.json()) as { message?: string; code?: string };
  } catch {
    return null;
  }
}

async function request<T>(url: string, init: RequestInit, options: ApiOptions): Promise<T> {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const errorKey = options.errorKey ?? "error.unexpected";

  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (isAbort(error)) throw error;
    // Kein Netz: dieselbe Aussage wie `upstreamError` auf der Serverseite.
    throw new ApiError(message(locale, "error.unavailable"), 0);
  }

  if (!response.ok) {
    const body = await errorBody(response);
    throw new ApiError(body?.message ?? message(locale, errorKey), response.status, body?.code ?? null);
  }

  return (await response.json()) as T;
}

/** GET mit Suchparametern; wirft `ApiError`. */
export function apiGet<T>(
  path: string,
  params?: URLSearchParams | Record<string, ParamValue>,
  options: ApiOptions = {},
): Promise<T> {
  const search = searchOf(params);
  return request<T>(
    search ? `${path}?${search}` : path,
    { method: "GET", signal: options.signal, cache: options.cache },
    options,
  );
}

/**
 * POST/PATCH/DELETE mit JSON-Körper. Fire-and-forget-Aufrufer hängen ein
 * `.catch()` an — der nächste Takt versucht es erneut.
 */
export function apiSend<T>(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body: unknown,
  options: ApiOptions = {},
): Promise<T> {
  return request<T>(
    path,
    {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: options.signal,
      cache: options.cache,
    },
    options,
  );
}
