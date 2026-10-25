import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale } from "@/i18n/config";
import { z } from "zod";
import { findStops, findStopsNearby } from "@/server/usecases/stops";
import { badRequest, cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";
import { parseCoords } from "@/lib/coords";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  q: z.string().trim().optional(),
  /** "lon,lat" — naechste Haltestellen zum GPS-Punkt statt Textsuche. */
  coord: z.string().regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/).optional(),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));

  const locale: Locale = parsed.data.locale;

  try {
    if (parsed.data.coord) {
      const coords = parseCoords(parsed.data.coord);
      if (!coords) return badRequest("coord: lon,lat");
      return cachedJson({ stops: await findStopsNearby(coords.lat, coords.lon, 500, locale) }, TTL.stops);
    }
    const query = parsed.data.q ?? "";
    if (query.trim().length < 3) return badRequest("q: mindestens 3 Zeichen");
    return cachedJson({ stops: await findStops(query, locale) }, TTL.stops);
  } catch (error) {
    return upstreamError(error, locale);
  }
}
