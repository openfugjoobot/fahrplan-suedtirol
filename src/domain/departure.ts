import type { Notice } from "./notice";
import type { Punctuality } from "./punctuality";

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
  line: string;
  product: string;
  /** EFA MOT-Code der Linie, z. B. "0" Zug, "5" Bus, "6" Seilbahn. */
  mot?: string;
  destination: string;
  planned: string | null;
  realtime: string | null;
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

export interface DeparturesResult {
  stop: string | null;
  departures: Departure[];
}
