import { NextRequest } from "next/server";
import { z } from "zod";
import { getTripRun } from "@/server/usecases/tripRun";
import { cachedJson, upstreamError, validationError } from "@/lib/http";
import { TTL } from "@/server/cache";

const Query = z.object({
  /** Haltestelle, an der wir die Fahrt angetroffen haben. */
  stop: z.string().min(1),
  /** EFA `tripCode` (in der Abfahrtsantwort `servingLine.key`). */
  tripKey: z.string().min(1),
  /** EFA `stateless` der Linie (`servingLine.stateless`). */
  line: z.string().min(1),
  /** Fahrplanzeit aus der Maske; ohne Angabe „jetzt“ in Europe/Rome. */
  date: z.string().regex(/^\d{8}$/).optional(),
  time: z.string().regex(/^\d{4}$/).optional(),
});

export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return validationError(parsed.error);
  const { stop, tripKey, line, date, time } = parsed.data;

  try {
    return cachedJson(await getTripRun({ stop, tripKey, line, date, time }), TTL.departures);
  } catch (error) {
    return upstreamError(error);
  }
}
