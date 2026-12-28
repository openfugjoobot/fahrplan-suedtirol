import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { z } from "zod";
import { getDepartures } from "@/server/usecases/departures";
import { parseModes } from "@/domain/transportModes";
import { badRequest, cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";
import { withStats } from "@/server/stats/withStats";
import { statsSource, trackDepartureSearch } from "@/server/stats/track";
import { stopId } from "@/app/api/params";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  /** Haltestellen-ID. Fehlt bei Umkreissuche (dann `coord`). */
  stop: stopId.optional(),
  limit: z.coerce.number().int().min(1).max(80).default(25),
  /** "lon,lat" — dann Abfahrten aller Haltestellen im Umkreis. */
  coord: z.string().regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/).optional(),
  radius: z.coerce.number().int().min(100).max(2000).optional(),
  /** Ankünfte statt Abfahrten. */
  arrivals: z.enum(["1", "0"]).optional(),
  /** Verkehrsmittel: "train,bus,cable" — wie der Filter der Suchmaske. */
  modes: z.string().optional(),
  /** Fahrplanzeit aus der Maske; ohne Angabe „jetzt“ in Europe/Rome. */
  date: z.string().regex(/^\d{8}$/).optional(),
  time: z.string().regex(/^\d{4}$/).optional(),
});

async function handleGet(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));
  // Entweder eine Haltestelle oder eine Koordinate — sonst gibt es nichts abzufragen.
  if (!parsed.data.stop && !parsed.data.coord) return badRequest("stop oder coord nötig");

  const locale: Locale = parsed.data.locale;
  const modes = parseModes(parsed.data.modes) ?? [];

  try {
    const result = await getDepartures(parsed.data.stop ?? "", parsed.data.limit, {
      coord: parsed.data.coord,
      radius: parsed.data.radius,
      arrivals: parsed.data.arrivals === "1",
      locale,
      modes,
      date: parsed.data.date,
      time: parsed.data.time,
    });
    trackDepartureSearch(
      {
        locale,
        stop: parsed.data.stop,
        source: statsSource(request.nextUrl.searchParams.get("source")),
      },
      result,
    );
    return cachedJson(result, TTL.departures);
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("departures", handleGet);
