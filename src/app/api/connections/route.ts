import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, efaLanguage, type Locale } from "@/i18n/config";
import { z } from "zod";
import { searchConnections } from "@/server/usecases/connections";
import { forDisplay } from "@/domain/connection";
import { parseModes } from "@/domain/transportModes";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";
import { SearchOptionParams } from "@/app/api/searchOptionParams";
import { searchPlace } from "@/app/api/params";
import { withStats } from "@/server/stats/withStats";
import { statsSource, trackConnectionSearch } from "@/server/stats/track";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  from: searchPlace,
  to: searchPlace,
  via: searchPlace.optional(),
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
        source: statsSource(request.nextUrl.searchParams.get("source")),
      },
      result,
    );
    return cachedJson(forDisplay(result), TTL.connections);
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("connections", handleGet);
