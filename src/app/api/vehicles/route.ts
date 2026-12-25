import { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { z } from "zod";
import { getVehicles } from "@/server/usecases/vehicles";
import { noStoreJson, upstreamError, validationError, localeFromRequest } from "@/lib/http";
import { withStats } from "@/server/stats/withStats";

/**
 * Kein CDN-Cache (`no-store`): 5-s-Positionen aus einem Rand-Cache wären
 * langsamer als direkt. Der Server selbst dämpft Bursts (TTL 4 s).
 */
export const dynamic = "force-dynamic";

const Query = z.object({
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE).catch(DEFAULT_LOCALE),
});

async function handleGet(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error, localeFromRequest(request));

  const locale: Locale = parsed.data.locale;
  try {
    return noStoreJson({ vehicles: await getVehicles() });
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("vehicles", handleGet);
