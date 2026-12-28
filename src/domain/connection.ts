import type { Notice } from "./notice";
import type { Punctuality } from "./punctuality";

export interface StopPoint {
  /** EFA-Haltestellen-ID (`ref.id`), z. B. "66000468". */
  id?: string;
  name: string;
  platform: string | null;
  planned: string | null;
  realtime: string | null;
  /** Datum des Halts im Format YYYY-MM-DD (aus EFA dateTime.date). */
  date?: string | null;
  punctuality: Punctuality;
  coords?: string;
  /** Tarifzone des Halts (EFA `ref.zone`, z. B. "apb:4001"). */
  tariffZone?: string;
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
  /**
   * Die Fahrt bedient diesen Halt nicht (EFA `realtimeStatus:
   * NO_CALL_AT_STOP`) — der Halt wird uebersprungen, nicht angefahren.
   */
  skipped?: boolean;
  platform?: string | null;
  /** WGS84 "lon,lat" des Halts (EFA `ref.coords`). */
  coords?: string;
  /**
   * Tarifzone des Halts (EFA `ref.zone`, z. B. "apb:4001"). Wird fuer die
   * Fahrpreisabfrage gebraucht: der Ticketing-Dienst erwartet diese Zone als
   * `platform` im `tripInfo`. Bewusst aus `stopSeq`, dort steht sie —
   * `points[].ref` traegt sie nicht.
   */
  tariffZone?: string;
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
  /**
   * EFA `mode.diva.tripCode` — dieselbe Fahrtkennung, die in der Abfahrt
   * `servingLine.key` heisst. Der Fahrtbegleiter braucht sie, um den Verlauf
   * dieser Etappe nachzuladen (`XML_STOPSEQCOORD_REQUEST`).
   */
  tripKey?: string;
  /** EFA `mode.diva.stateless` — Linie samt Richtung und Fahrplanperiode. */
  lineStateless?: string;
  /** Zwischenhalte MIT Zeit und Verspaetung (fuer die Detailansicht). */
  intermediateStops: TripStop[];
  path?: string;
  /** EFA MOT list of this leg, e.g. "5" for bus. */
  mot?: string;
  /** EFA mode.type: 99 ist ein Fußweg (mode.motType fehlt dort). */
  modeType?: string;
  /**
   * Roh-Etappe in EFA-Form (`points`, `mode`, `stopSeq`). Nur für die
   * Fahrpreisabfrage beim Ticketing-Dienst — nie in der Anzeige verwenden.
   */
  raw?: unknown;
}

export interface Connection {
  /** Meldungen an dieser Verbindung (Sperren, Ersatzverkehr …). */
  notices?: Notice[];
  depart: string | null;
  arrive: string | null;
  duration: string;
  interchange: number;
  legs: Leg[];
  /**
   * EFA-Tarifblock der Verbindung (`itdFare`). Wird nicht angezeigt, sondern
   * an den Ticketing-Dienst weitergereicht: ohne ihn berechnet er keine
   * Zuzahlungen fuer den Suedtirol-Pass.
   */
  itdFare?: unknown;
}

export interface Session {
  sessionId: string;
  requestId: string;
}

/**
 * Fussweg-Etappen. EFA nutzt beide Codes: 99 fuer einen reinen Fussweg,
 * 100 fuer den Weg zur Haltestelle. Sie fahren nicht — ein Umstieg ist nur
 * der Wechsel zwischen zwei Fahrten, und einen Fahrschein braucht es nicht.
 */
const WALK_MODE_TYPES = new Set(["99", "100"]);

/** Etappe mit Fahrzeug (Bus, Bahn, Seilbahn) — keine Fussweg-Etappe. */
export function isRideLeg(leg: { modeType?: string }): boolean {
  return !WALK_MODE_TYPES.has(String(leg.modeType ?? ""));
}

/**
 * Umstiege einer Verbindung: die Zahl der Fahrt-Wechsel, nicht die Zahl der
 * Etappen. Ein Fussweg davor, dazwischen oder am Ziel ist kein Umstieg —
 * „Fussweg → Bus" stieg ein, es stieg nicht um. Vorher stand hier
 * `legs.length - 1`, damit zaehlte der Fussweg zur Haltestelle als Umstieg
 */
export function countInterchanges(legs: ReadonlyArray<{ modeType?: string }>): number {
  return Math.max(0, legs.filter(isRideLeg).length - 1);
}

export interface ConnectionsResult {
  origin: string | null;
  destination: string | null;
  connections: Connection[];
  warnings: string[];
  session: Session | null;
}

/**
 * Die Antwortform für die Anzeige: ohne die beiden Felder, die nur der Server
 * braucht.
 *
 * `Leg.raw` ist die EFA-Rohetappe (`points`, `mode`, `stopSeq`) und
 * `Connection.itdFare` der Tarifblock aus derselben Anfrage. Beide holt die
 * Fahrpreisabfrage serverseitig wieder aus dem Cache; im Browser liest sie
 * niemand. Gemessen an einer echten Suche mit neun Verbindungen waren das
 * 825 KB (`raw`) und 276 KB (`itdFare`) von 1722 KB.
 *
 * Damit verlässt kein Wire-Format `efa/` in Richtung Client (AGENTS.md).
 */
export function forDisplay(result: ConnectionsResult): ConnectionsResult {
  return {
    ...result,
    connections: result.connections.map((connection) => {
      const ohneTarif: Connection = { ...connection };
      delete ohneTarif.itdFare;
      return {
        ...ohneTarif,
        legs: ohneTarif.legs.map((leg) => {
          const ohneRoh: Leg = { ...leg };
          delete ohneRoh.raw;
          return ohneRoh;
        }),
      };
    }),
  };
}
