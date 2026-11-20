import { NextResponse } from "next/server";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { z, ZodError } from "zod";
import { EfaError, EfaRejected, EfaTimeout, EfaUnavailable } from "@/efa/errors";

export interface ApiErrorBody {
  code: string;
  message: string;
}

/**
 * Antwort, die der CDN cachen darf. Auf Vercel hat jede Funktions-Instanz
 * ihren eigenen Speicher — ein gemeinsamer Cache ist dort der CDN-Cache.
 * `s-maxage` gilt nur fuer geteilte Caches, bewusst ohne `max-age`: der
 * Browser soll Fahrplandaten nicht selbst halten und dann minutenalte
 * Abfahrten zeigen. `stale-while-revalidate` liefert kurz einen alten Stand
 * aus, waehrend im Hintergrund neu geholt wird.
 */
export function cachedJson<T>(body: T, ttlSec: number): NextResponse<T> {
  return NextResponse.json(body, {
    headers: {
      "Cache-Control": `public, s-maxage=${ttlSec}, stale-while-revalidate=${ttlSec}`,
    },
  });
}

/**
 * Antwort, die kein Cache halten darf: Fahrzeugpositionen sind nach 5 s
 * veraltet, und die Route cacht schon selbst (4 s). Ein CDN-Treffer würde
 * ältere Positionen liefern als der Server gerade hat.
 */
export function noStoreJson<T>(body: T): NextResponse<T> {
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Fehlertexte aus dem Katalog — auch der Server spricht die Sprache des
 * Aufrufers. Eine Quelle fuer beide Seiten: `src/i18n/messages`.
 */
function fehlerText(key: "error.timeout" | "error.unavailable" | "error.rejected" | "error.unexpected" | "error.badRequest", locale: Locale = DEFAULT_LOCALE) {
  return getMessages(locale)[key];
}

/**
 * Sprache aus der Anfrage — fuer den Fall, dass die Pruefung schon scheitert
 * (dann gibt es kein geparstes Ergebnis, aber die Fehlermeldung soll trotzdem
 * in der Sprache des Aufrufers kommen).
 */
export function localeFromRequest(request: { nextUrl: { searchParams: URLSearchParams } }): Locale {
  const wert = request.nextUrl.searchParams.get("locale");
  return isLocale(wert) ? wert : DEFAULT_LOCALE;
}

export function badRequest(message: string): NextResponse<ApiErrorBody> {
  return NextResponse.json({ code: "bad_request", message }, { status: 400 });
}

/** Maps every EFA failure to one consistent response shape. */
export function upstreamError(error: unknown, locale: Locale = DEFAULT_LOCALE): NextResponse<ApiErrorBody> {
  if (error instanceof EfaTimeout) {
    return NextResponse.json({ code: "efa_timeout", message: fehlerText("error.timeout", locale) }, { status: 504 });
  }
  if (error instanceof EfaUnavailable) {
    return NextResponse.json({ code: "efa_unavailable", message: fehlerText("error.unavailable", locale) }, { status: 502 });
  }
  if (error instanceof EfaRejected) {
    return NextResponse.json({ code: "efa_rejected", message: fehlerText("error.rejected", locale) }, { status: 502 });
  }
  if (error instanceof EfaError) {
    return NextResponse.json({ code: "efa_error", message: error.message }, { status: 502 });
  }
  console.error("unhandled api error", error);
  return NextResponse.json({ code: "internal", message: fehlerText("error.unexpected", locale) }, { status: 500 });
}

export function validationError(error: ZodError, locale: Locale = DEFAULT_LOCALE): NextResponse<ApiErrorBody> {
  const first = error.issues[0];
  return badRequest(
    first ? `${first.path.join(".")}: ${first.message}` : fehlerText("error.badRequest", locale),
  );
}

/** Zod-Preprocessing für Boolean-Query-Parameter ("1", "true", "0", "false"). */
export const zBooleanQuery = z.preprocess(
  (v) => v === "1" || v === "true",
  z.boolean(),
);
