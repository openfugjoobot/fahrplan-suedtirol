import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale } from "@/i18n/config";
import { z } from "zod";
import { getDepartures } from "@/server/usecases/departures";
import { parseModes } from "@/domain/transportModes";
import { badRequest, cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  /** Haltestellen-ID. Fehlt bei Umkreissuche (dann `coord`). */
  stop: z.string().min(1).optional(),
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

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));
  // Entweder eine Haltestelle oder eine Koordinate — sonst gibt es nichts abzufragen.
  if (!parsed.data.stop && !parsed.data.coord) return badRequest("stop oder coord nötig");

  const locale: Locale = parsed.data.locale;

  try {
    return cachedJson(
      await getDepartures(parsed.data.stop ?? "", parsed.data.limit, {
        coord: parsed.data.coord,
        radius: parsed.data.radius,
        arrivals: parsed.data.arrivals === "1",
        locale,
        modes: parseModes(parsed.data.modes),
        date: parsed.data.date,
        time: parsed.data.time,
      }),
      TTL.departures,
    );
  } catch (error) {
    return upstreamError(error, locale);
  }
}
