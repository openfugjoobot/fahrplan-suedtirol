import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES } from "@/i18n/config";
import { z } from "zod";
import { getFares } from "@/server/usecases/fares";
import { parseModes } from "@/domain/transportModes";
import { cachedJson, localeFromRequest, upstreamError, validationError } from "@/lib/http";
import { TTL } from "@/server/cache";
import { SearchOptionParams } from "@/app/api/searchOptionParams";
import { searchPlace } from "@/app/api/params";
import { withStats } from "@/server/stats/withStats";

/**
 * Fahrpreise einer Verbindung.
 * Der Aufrufer kennt nur die Verbindung, nicht die Zonen: Start, Ziel, Zeit
 * und Filter kommen als Suchparameter. Nachgeholt wird die Verbindung im
 * Use-Case (`getFares`) — so muss sie nicht als JSON durch die URL wandern.
 * Die Suchoptionen gehoeren dazu: Der Use-Case sucht dieselbe Liste erneut,
 * und `index` zeigt nur dann auf dieselbe Fahrt, wenn beide Abfragen
 * dieselben Filter tragen.
 */
const Query = z.object({
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  from: searchPlace,
  to: searchPlace,
  via: searchPlace.optional(),
  /** EFA-Format: YYYYMMDD. */
  date: z.string().regex(/^\d{8}$/),
  /** EFA-Format: HHMM. */
  time: z.string().regex(/^\d{4}$/),
  arrival: z.enum(["1", "0"]).default("0"),
  /** Welche der gefundenen Verbindungen (Index in der Liste). */
  index: z.coerce.number().int().min(0).max(9).default(0),
}) .merge(SearchOptionParams);

async function handleGet(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = Query.safeParse(params);
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));

  const { from, to, via, date, time, arrival, index, locale, modes, ...options } = parsed.data;

  try {
    return cachedJson(
      await getFares({
        from,
        to,
        via: via || null,
        date,
        time,
        arrival: arrival === "1",
        index,
        locale,
        options: {
          ...options,
          modes: parseModes(modes),
        },
      }),
      TTL.connections,
    );
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("fares", handleGet);
