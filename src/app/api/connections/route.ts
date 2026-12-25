import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, efaLanguage, type Locale } from "@/i18n/config";
import { z } from "zod";
import { searchConnections } from "@/server/usecases/connections";
import { parseModes } from "@/domain/transportModes";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";
import { SearchOptionParams } from "@/app/api/searchOptionParams";
import { withStats } from "@/server/stats/withStats";
import { trackConnectionSearch } from "@/server/stats/track";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  from: z.string().min(1),
  to: z.string().min(1),
  via: z.string().optional(),
  date: z.string().regex(/^\d{8}$/, "YYYYMMDD"),
  time: z.string().regex(/^\d{4}$/, "HHMM"),
  arr: z.enum(["0", "1"]).optional(),
}) .merge(SearchOptionParams);

async function handleGet(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = Query.safeParse(params);
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));
  const { from, to, via, date, time, arr, modes, ...options } = parsed.data;
  const locale: Locale = parsed.data.locale;
  const parsedModes = parseModes(modes) ?? [];

  try {
    const result = await searchConnections({
      from,
      to,
      via: via || null,
      date,
      time,
      arrival: arr === "1",
      // Sprache des Nutzers: EFA liefert dann italienische Haltestellennamen.
      language: efaLanguage(locale),
      options: {
        ...options,
        modes: parsedModes.length > 0 ? parsedModes : undefined,
      },
    });
    trackConnectionSearch(
      {
        locale,
        from,
        to,
        via: via ?? null,
        arrival: arr === "1",
        routeType: options.routeType,
        maxChanges: options.maxChanges,
        walkingSpeed: options.walkingSpeed,
        noStairs: options.noStairs,
        noEscalators: options.noEscalators,
        noElevators: options.noElevators,
        lowPlatformOnly: options.lowPlatformOnly,
        wheelchair: options.wheelchair,
        bikeTakeAlong: options.bikeTakeAlong,
        longDistance: options.longDistance,
        modes: parsedModes,
      },
      result,
    );
    return cachedJson(result, TTL.connections);
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("connections", handleGet);
