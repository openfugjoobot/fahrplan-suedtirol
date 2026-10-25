import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, efaLanguage, isLocale, type Locale } from "@/i18n/config";
import { z } from "zod";
import { searchConnections } from "@/server/usecases/connections";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";

const Options = z.object({
  routeType: z.enum(["leasttime", "leastinterchange", "leastwalking", "direct"]).optional(),
  maxChanges: z.coerce.number().int().min(0).max(9).optional(),
  walkingSpeed: z.enum(["normal", "slow", "fast"]).optional(),
  noStairs: z.coerce.boolean().optional(),
  noEscalators: z.coerce.boolean().optional(),
  noElevators: z.coerce.boolean().optional(),
  lowPlatformOnly: z.coerce.boolean().optional(),
  wheelchair: z.coerce.boolean().optional(),
  bikeTakeAlong: z.coerce.boolean().optional(),
  longDistance: z.coerce.boolean().optional(),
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

  // booleans arrive as "1"/"true" — zod.coerce turns "false" into true, so normalise here
  const flags = Object.fromEntries(
    Object.entries(request.nextUrl.searchParams.entries())
      .filter(([key]) => ["noStairs", "noEscalators", "noElevators", "lowPlatformOnly", "wheelchair", "bikeTakeAlong", "longDistance"].includes(key))
      .map(([key, value]) => [key, value === "1" || value === "true"]),
  );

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
        ...flags,
        modes: modes ? (modes.split(",").filter(Boolean) as Array<"train" | "bus" | "cable">) : undefined,
      },
    });
    return cachedJson(result, TTL.connections);
  } catch (error) {
    return upstreamError(error, locale);
  }
}
