import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, efaLanguage, type Locale } from "@/i18n/config";
import { z } from "zod";
import { searchConnections } from "@/server/usecases/connections";
import { parseModes } from "@/domain/transportModes";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";

/** Query-Booleans: "1"/"true" sind wahr, "0"/"false" und fehlend sind falsch. */
const queryBoolean = z.preprocess(
  (value) => (value === undefined ? undefined : value === "1" || value === "true"),
  z.boolean().optional(),
);

const Options = z.object({
  routeType: z.enum(["leasttime", "leastinterchange", "leastwalking", "direct"]).optional(),
  maxChanges: z.coerce.number().int().min(0).max(9).optional(),
  walkingSpeed: z.enum(["normal", "slow", "fast"]).optional(),
  noStairs: queryBoolean,
  noEscalators: queryBoolean,
  noElevators: queryBoolean,
  lowPlatformOnly: queryBoolean,
  wheelchair: queryBoolean,
  bikeTakeAlong: queryBoolean,
  longDistance: queryBoolean,
  modes: z.string().optional(),
});

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  from: z.string().min(1),
  to: z.string().min(1),
  via: z.string().optional(),
  date: z.string().regex(/^\d{8}$/, "YYYYMMDD"),
  time: z.string().regex(/^\d{4}$/, "HHMM"),
  arr: z.enum(["0", "1"]).optional(),
}) .merge(Options);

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
