import type { Notice } from "./notice";
import type { Punctuality } from "./punctuality";

export interface StopPoint {
  name: string;
  platform: string | null;
  planned: string | null;
  realtime: string | null;
  /** Datum des Halts im Format YYYY-MM-DD (aus EFA dateTime.date). */
  date?: string | null;
  punctuality: Punctuality;
  coords?: string;
  cancelled: boolean;
}

/**
 * Ein Halt im Verlauf einer Fahrt — genutzt fuer die Zwischenhalte einer
 * Etappe UND fuer das „davor/danach" einer Abfahrt (Fahrzeugverlauf).
 */
export interface TripStop {
  /** EFA-Haltestellen-ID (`ref.id`), sofern die Quelle sie liefert. */
  id?: string;
  name: string;
  place?: string;
  /** Planzeit "HH:MM" (Abfahrt, sonst Ankunft). */
  time: string | null;
  /** Verspaetung in Minuten; `null` = keine Prognose (nicht: puenktlich). */
  delayMin: number | null;
  platform?: string | null;
  /** WGS84 "lon,lat" des Halts (EFA `ref.coords`). */
  coords?: string;
}

export interface Leg {
  /** Meldungen an dieser Etappe. */
  notices?: Notice[];
  line: string;
  product: string;
  /** EFA-Liniensymbol, z. B. "REG" für Regionalzug. */
  symbol?: string;
  /** EFA-Liniencode (mode.code), z. B. "17" für Ersatzbus. */
  code?: string;
  destination: string;
  durationMin: number;
  departure: StopPoint | null;
  arrival: StopPoint | null;
  /** Zwischenhalte MIT Zeit und Verspaetung (fuer die Detailansicht). */
  intermediateStops: TripStop[];
  path?: string;
  /** EFA MOT list of this leg, e.g. "5" for bus. */
  mot?: string;
  /** EFA mode.type: 99 ist ein Fußweg (mode.motType fehlt dort). */
  modeType?: string;
}

export interface Connection {
  /** Meldungen an dieser Verbindung (Sperren, Ersatzverkehr …). */
  notices?: Notice[];
  depart: string | null;
  arrive: string | null;
  duration: string;
  interchange: number;
  legs: Leg[];
}

export interface Session {
  sessionId: string;
  requestId: string;
}

export interface ConnectionsResult {
  origin: string | null;
  destination: string | null;
  connections: Connection[];
  warnings: string[];
  session: Session | null;
}
