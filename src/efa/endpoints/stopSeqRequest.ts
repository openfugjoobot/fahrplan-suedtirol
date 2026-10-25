import type { TripRun } from "@/domain/departure";
import { efaGet } from "../client";
import type { EfaLanguage } from "@/i18n/config";
import { mapTripRun } from "../mappers/stopSeq";

/**
 * Die ganze Fahrt zu einer Abfahrt — alle Halte und die Fahrspur.
 *
 * `tripCode` und `line` kommen aus der Abfahrtsantwort selbst:
 * `servingLine.key` ist EFAs `tripCode`, `servingLine.stateless` die Linie
 * samt Richtung und Fahrplanperiode. Ohne `tripCode` liefert EFA eine leere
 * Halteliste (`diva.tripCode` bleibt dann "0"), deshalb ist er Pflicht.
 *
 * `tStOTType=ALL` ist entscheidend: mit `NEXT` schneidet EFA beides an der
 * uebergebenen Haltestelle ab — die Halteliste beginnt dort, und die Fahrspur
 * ebenfalls. Nachgemessen am 25.10. an R 17157 (Brenner–Meran): NEXT ab Bozen
 * 11 Halte / 825 Spurpunkte, ALL 19 Halte / 2528 Spurpunkte ab dem Brenner.
 * Ohne ALL fehlte damit genau der gefahrene Teil — auf der Karte der graue.
 * (`PREV` verhaelt sich wie NEXT.)
 */
export async function fetchTripRun(params: {
  stop: string;
  tripKey: string;
  line: string;
  /** Fahrplanzeit "YYYYMMDD" / "HHMM"; ohne Angabe "jetzt" in Europe/Rome. */
  date?: string;
  time?: string;
  /** Sprache fuer EFA (`de`/`it`). */
  language?: EfaLanguage;
}): Promise<TripRun> {
  const result = await efaGet<unknown>("XML_STOPSEQCOORD_REQUEST", {
    language: params.language ?? "de",
    tripCode: params.tripKey,
    line: params.line,
    stop: params.stop,
    date: params.date,
    time: params.time,
    tStOTType: "ALL",
  });
  if (!result.ok) throw result.error;
  return mapTripRun(result.data);
}
