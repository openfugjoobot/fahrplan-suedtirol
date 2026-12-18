import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { z } from "zod";
import { getMapPins } from "@/server/usecases/mapPins";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";

const Query = z.object({
  /** Sprache des Aufrufers — fuer EFA und die Fehlertexte. */
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  /*
    120 km: der Ueberblick unter z12 laedt EINEN festen Kreis um Bozen
    (`STOPS_OVERVIEW_RADIUS_M`). EFA beantwortet das in ~1,3 s mit dem
    gesamten Haltestellenbestand; 25 km waeren dort nur ein Punkt in der Mitte.
  */
  radius: z.coerce.number().int().min(100).max(120000).default(2000),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));

  const locale: Locale = parsed.data.locale;

  try {
    return cachedJson({ pins: await getMapPins(parsed.data.lat, parsed.data.lon, parsed.data.radius, locale) }, TTL.pins);
  } catch (error) {
    return upstreamError(error, locale);
  }
}
