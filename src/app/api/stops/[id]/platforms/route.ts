import { NextRequest } from "next/server";
import { getPlatforms } from "@/server/usecases/mapPins";
import { type Locale } from "@/i18n/config";
import { cachedJson, localeFromRequest, upstreamError } from "@/lib/http";
import { TTL } from "@/server/cache";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  // Sprache des Aufrufers: EFA liefert danach die Steig-Namen.
  const locale: Locale = localeFromRequest(request);
  try {
    return cachedJson({ platforms: await getPlatforms(id, locale) }, TTL.platforms);
  } catch (error) {
    return upstreamError(error, locale);
  }
}
