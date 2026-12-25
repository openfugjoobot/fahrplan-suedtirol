import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { z } from "zod";
import { getMapPins } from "@/server/usecases/mapPins";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";
import { withStats } from "@/server/stats/withStats";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  /*
    120 km: der Ausschnitt ab z11 braucht mit Vorlauf bis zu ~115 km Radius.
    EFA beantwortet den Kreis in ~1,3 s mit dem gesamten Haltestellenbestand.
  */
  radius: z.coerce.number().int().min(100).max(120000).default(2000),
});

async function handleGet(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));

  const locale: Locale = parsed.data.locale;

  try {
    return cachedJson({ pins: await getMapPins(parsed.data.lat, parsed.data.lon, parsed.data.radius, locale) }, TTL.pins);
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("map-pins", handleGet);
