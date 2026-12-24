import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, efaLanguage, type Locale } from "@/i18n/config";
import { z } from "zod";
import { searchConnections } from "@/server/usecases/connections";
import { parseModes } from "@/domain/transportModes";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";
import { SearchOptionParams } from "@/app/api/searchOptionParams";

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

export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = Query.safeParse(params);
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));
  const { from, to, via, date, time, arr, modes, ...options } = parsed.data;
  const locale: Locale = parsed.data.locale;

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
        modes: parseModes(modes),
      },
    });
    return cachedJson(result, TTL.connections);
  } catch (error) {
    return upstreamError(error, locale);
  }
}
