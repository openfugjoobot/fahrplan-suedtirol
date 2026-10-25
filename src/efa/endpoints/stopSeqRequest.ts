import type { TripRun } from "@/domain/departure";
import { efaGet } from "../client";
import { mapTripRun } from "../mappers/stopSeq";

/**
 * Die ganze Fahrt zu einer Abfahrt — alle Halte und die Fahrspur.
 *
 * `tripCode` und `line` kommen aus der Abfahrtsantwort selbst:
 * `servingLine.key` ist EFAs `tripCode`, `servingLine.stateless` die Linie
 * samt Richtung und Fahrplanperiode. Ohne `tripCode` liefert EFA eine leere
 * Halteliste (`diva.tripCode` bleibt dann "0"), deshalb ist er Pflicht.
 *
 * `tStOTType=NEXT` waehlt die naechste Auspraegung der Fahrt; mit gesetztem
 * `tripCode` ist die Fahrt ohnehin eindeutig (PREV liefert dasselbe).
 */
export async function fetchTripRun(params: {
  stop: string;
  tripKey: string;
  line: string;
  /** Fahrplanzeit "YYYYMMDD" / "HHMM"; ohne Angabe "jetzt" in Europe/Rome. */
  date?: string;
  time?: string;
}): Promise<TripRun> {
  const result = await efaGet<unknown>("XML_STOPSEQCOORD_REQUEST", {
    tripCode: params.tripKey,
    line: params.line,
    stop: params.stop,
    date: params.date,
    time: params.time,
    tStOTType: "NEXT",
  });
  if (!result.ok) throw result.error;
  return mapTripRun(result.data);
}
