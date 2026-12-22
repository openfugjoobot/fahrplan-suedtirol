import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES } from "@/i18n/config";
import { z } from "zod";
import { getFares } from "@/server/usecases/fares";
import { cachedJson, localeFromRequest, upstreamError, validationError } from "@/lib/http";
import { TTL } from "@/server/cache";

/**
 * Fahrpreise einer Verbindung.
 *
 * Der Aufrufer kennt nur die Verbindung, nicht die Zonen: Start, Ziel, Zeit
 * und Filter kommen als Suchparameter. Nachgeholt wird die Verbindung im
 * Use-Case (`getFares`) — so muss sie nicht als JSON durch die URL wandern.
 */
const Query = z.object({
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  from: z.string().min(1),
  to: z.string().min(1),
  /** EFA-Format: YYYYMMDD. */
  date: z.string().regex(/^\d{8}$/),
  /** EFA-Format: HHMM. */
  time: z.string().regex(/^\d{4}$/),
  arrival: z.enum(["1", "0"]).default("0"),
  /** Welche der gefundenen Verbindungen (Index in der Liste). */
  index: z.coerce.number().int().min(0).max(9).default(0),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));

  const { from, to, date, time, arrival, index, locale } = parsed.data;

  try {
    return cachedJson(
      await getFares({ from, to, date, time, arrival: arrival === "1", index, locale }),
      TTL.connections,
    );
  } catch (error) {
    return upstreamError(error, locale);
  }
}
