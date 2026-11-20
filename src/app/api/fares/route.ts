import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { z } from "zod";
import { searchConnections } from "@/server/usecases/connections";
import { fetchFares } from "@/server/usecases/fares";
import { cachedJson, localeFromRequest, validationError, upstreamError } from "@/lib/http";
import { cache, TTL } from "@/server/cache";

/**
 * Fahrpreise einer Verbindung.
 *
 * Der Aufrufer kennt nur die Verbindung, nicht die Zonen: Start, Ziel, Zeit
 * und Filter kommen als Suchparameter, hier wird die Verbindung erneut bei
 * EFA geholt (kommt aus dem Cache) und daraus der Preis erfragt. So muss die
 * Verbindung nicht als JSON durch die URL wandern.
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
  const language: Locale = locale;

  try {
    const result = await searchConnections({
      from,
      to,
      date,
      time,
      arrival: arrival === "1",
      language: language === "it" ? "it" : "de",
    });
    const connection = result.connections[index];
    if (!connection) return cachedJson({ tickets: [] }, TTL.departures);

    /*
      Der Preis haengt an der konkreten Verbindung (Etappen, Zonen), deshalb
      im Schluessel: Start, Ziel, Zeit und Index. `tickets` kommt vom
      Ticketing-Dienst, der ohnehin cached.
    */
    const fares = await cache.wrap(
      `fare:${from}:${to}:${date}:${time}:${arrival}:${index}:${locale}`,
      TTL.connections,
      () => fetchFares(connection, locale),
    );

    return cachedJson(fares, TTL.connections);
  } catch {
    return upstreamError("efa", locale);
  }
}
