import { NextRequest } from "next/server";
import { z } from "zod";
import { getPlatforms } from "@/server/usecases/mapPins";
import { type Locale } from "@/i18n/config";
import { cachedJson, localeFromRequest, upstreamError, validationError } from "@/lib/http";
import { TTL } from "@/server/cache";
import { withStats } from "@/server/stats/withStats";
import { stopId } from "@/app/api/params";

/*
  Die ID kommt aus dem Pfad, geht in den Cache-Schluessel
  (`platforms:<locale>:<id>`) und in eine EFA-Anfrage. Ohne Grenze koennte ein
  Aufrufer den Schluesselraum beliebig aufblaehen und je Schluessel einen
  EFA-Aufruf ausloesen.
*/
const Params = z.object({ id: stopId });

async function handleGet(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const locale: Locale = localeFromRequest(request);
  const parsed = Params.safeParse(await context.params);
  if (!parsed.success) return validationError(parsed.error, locale);
  // Sprache des Aufrufers: EFA liefert danach die Steig-Namen.
  try {
    return cachedJson({ platforms: await getPlatforms(parsed.data.id, locale) }, TTL.platforms);
  } catch (error) {
    return upstreamError(error, locale);
  }
}

export const GET = withStats("stops/[id]/platforms", handleGet);
