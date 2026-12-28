import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { z } from "zod";
import { findStops, findStopsNearby } from "@/server/usecases/stops";
import { badRequest, cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";
import { parseCoords } from "@/lib/coords";
import { withStats } from "@/server/stats/withStats";
import { statsSource, trackStopSearch } from "@/server/stats/track";
import { searchText } from "@/app/api/params";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  q: searchText.optional(),
  /** "lon,lat" — naechste Haltestellen zum GPS-Punkt statt Textsuche. */
  coord: z.string().regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/).optional(),
});

async function handleGet(request: NextRequest) {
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
    const stops = await findStops(query, locale);
    // Nur die Anfrage zählen, nie den Suchtext: darin können Adressen stehen.
    trackStopSearch(statsSource(request.nextUrl.searchParams.get("source")));
    return cachedJson({ stops }, TTL.stops);
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("stops", handleGet);
