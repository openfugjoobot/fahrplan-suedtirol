import type { Notice } from "./notice";
import type { Punctuality } from "./punctuality";
import type { TripStop } from "./connection";

export interface Departure {
  /** Haltestelle, an der die Abfahrt stattfindet (bei Umkreissuche mehrere). */
  stopName?: string;
  stopCoords?: string;
  /** Fahrt faellt aus (EFA: realtimeStatus DEPARTURE_CANCELLED). */
  cancelled?: boolean;
  /** Meldungen, die an dieser Fahrt haengen (Sperren, Ersatzverkehr …). */
  notices?: Notice[];
  /** Haltestellen-ID — damit laesst sich die Haltestelle als Start setzen. */
  stopId?: string;
  /**
   * Kennung der Fahrt bei EFA: `servingLine.key` (in der XML-Antwort als
   * `tripCode`) und `servingLine.stateless` (Linie plus Richtung/Projekt).
   * Zusammen mit der Haltestelle holen sie den kompletten Fahrzeugverlauf
   * ueber `XML_STOPSEQCOORD_REQUEST` — die Abfahrtsliste selbst kennt nur
   * einen Ausschnitt.
   */
  tripKey?: string;
  lineStateless?: string;
  line: string;
  product: string;
  /** EFA MOT-Code der Linie, z. B. "0" Zug, "5" Bus, "6" Seilbahn. */
  mot?: string;
  destination: string;
  planned: string | null;
  realtime: string | null;
  /**
   * Fahrzeugverlauf: Halte VOR und NACH dieser Abfahrt (EFA `prevStopSeq` /
   * `onwardStopSeq`, mit `includeCompleteStopSeq=1`). Zeigt dem Fahrgast, wo
   * der Bus gerade ist und was noch kommt.
   */
  prevStops?: TripStop[];
  nextStops?: TripStop[];
  /** Entfernung der Haltestelle zum Suchpunkt in Metern (EFA, Umkreissuche). */
  distanceMeters?: number | null;
  /** Gehminuten laut EFA (dasselbe Feld wie die Entfernung). */
  walkMinutes?: number | null;
  /** Datum der Abfahrt im Format YYYY-MM-DD (aus EFA). */
  date?: string | null;
  punctuality: Punctuality;
  platform: string | null;
  countdownMin: number | null;
}

/**
 * Die ganze Fahrt: alle Halte von der ersten bis zur letzten Station — nicht
 * nur der Ausschnitt um unsere Haltestelle herum.
 */
export interface TripRun {
  /** Linienziel laut EFA (z. B. "Meran"), nicht der Endhalt. */
  destination: string | null;
  /** Kennung der Linie aus der Antwort (fuer Anzeige/Zuordnung). */
  lineName: string | null;
  /** Alle Halte in Fahrtrichtung. */
  stops: TripStop[];
  /** Geometrie der Fahrt "lon,lat lon,lat …" — dasselbe Format wie `leg.path`. */
  path: string | null;
}

export interface DeparturesResult {
  stop: string | null;
  departures: Departure[];
}
