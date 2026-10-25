import { NextRequest } from "next/server";
import { getMessages } from "@/server/usecases/messages";
import { type Locale } from "@/i18n/config";
import { cachedJson, localeFromRequest, upstreamError } from "@/lib/http";
import { TTL } from "@/server/cache";

export async function GET(request: NextRequest) {
  // Sprache des Aufrufers: EFA liefert danach die Meldungstexte.
  const locale: Locale = localeFromRequest(request);
  try {
    return cachedJson({ items: await getMessages(locale) }, TTL.messages);
  } catch (error) {
    return upstreamError(error, locale);
  }
}
