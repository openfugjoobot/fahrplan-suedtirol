import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { z } from "zod";
import { getTripRun } from "@/server/usecases/tripRun";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";
import { withStats } from "@/server/stats/withStats";
import { lineName, stopId, tripKey as tripKeyParam } from "@/app/api/params";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  /** Haltestelle, an der wir die Fahrt angetroffen haben. */
  stop: stopId,
  /** EFA `tripCode` (in der Abfahrtsantwort `servingLine.key`). */
  tripKey: tripKeyParam,
  /** EFA `stateless` der Linie (`servingLine.stateless`). */
  line: lineName,
  /** Fahrplanzeit aus der Maske; ohne Angabe „jetzt“ in Europe/Rome. */
  date: z.string().regex(/^\d{8}$/).optional(),
  time: z.string().regex(/^\d{4}$/).optional(),
});

async function handleGet(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));
  const { stop, tripKey, line, date, time } = parsed.data;

  const locale: Locale = parsed.data.locale;

  try {
    return cachedJson(await getTripRun({ stop, tripKey, line, date, time, locale }), TTL.departures);
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("trip-run", handleGet);
