import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { z } from "zod";
import { getVehicleStop } from "@/server/usecases/vehicleStop";
import { cachedJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { TTL } from "@/server/cache";

/**
 * Halt-Name zu einem Stop-Ref aus dem Fahrzeug-Feed.
 *
 * Der Ref wird nicht geprüft außer auf "nicht leer": welche Form EFA mag, ist
 * EFAs Sache, und eine Formprüfung hier würde genau die Ableitung wieder
 * einbauen, die nicht gewollt ist.
 */
const Query = z.object({
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
  ref: z.string().trim().min(1),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));

  const locale: Locale = parsed.data.locale;
  try {
    const stop = await getVehicleStop(parsed.data.ref, locale);
    if (!stop) return cachedJson({ stop: null }, TTL.stops);
    return cachedJson({ stop }, TTL.stops);
  } catch (error) {
    return upstreamError(error, locale);
  }
}
