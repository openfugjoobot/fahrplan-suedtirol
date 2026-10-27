/**
 * Fahrpreise einer Verbindung.
 *
 * Quelle ist der Ticketing-Dienst der Südtiroler Transportstrukturen
 * (`ticketing.services.sta.mobi`), nicht die EFA-Antwort. EFA fuehrt zwar
 * eigene Tarifdaten mit (`itdFare`), die sind aber als Auslaufposten
 * gekennzeichnet — der Ticketing-Dienst ist die verbindliche Quelle.
 *
 * Der Dienst will mehr als Start und Ziel: er rechnet den Preis aus den
 * Etappen der konkreten Verbindung. Dafür bekommt er die EFA-Legs als
 * `tripDetails` zurueck.
 *
 * `tripInfo` (Start-/Zielzone je Etappe) schicken wir NICHT: mit diesem
 * Feld antwortet der Dienst mit 503, ohne ihn mit 201 und Preisen. In der
 * Original-App ist es gesetzt, dort greift offenbar ein anderer Zweig —
 * fuer unsere Abfrage ist es unbrauchbar.
 */
import type { Connection, Leg } from "@/domain/connection";

const TICKETING_BASE = "https://ticketing.services.sta.mobi";

/** Der Dienst erwartet genau diese Version im Kopf, sonst antwortet er 400. */
const CLIENT_VERSION = "3.87.4";

export interface FarePrice {
  /** Betrag in Euro, z. B. 10.5. */
  value: number;
  currency: string;
}

export interface FareTicket {
  /**
   * Name des Dienstes, z. B. "Einzelfahrschein". NICHT zur Anzeige nutzen:
   * der Dienst antwortet je nach internem Cache-Zustand in wechselnder
   * Sprache. Die Anzeige kommt aus `kind` und den eigenen Sprachdateien.
   */
  name: string;
  /** SKU des Produkts, z. B. "BERGBAHN.TICKET.STADTTARIF.1FAHRT.ERWACHSENE". */
  sku: string;
  price: FarePrice | null;
  /** Einordnung fuer die Anzeige, siehe `fareCategory`. */
  kind: FareKind;
}

/** Grobe Art des Fahrscheins — die Anzeige unterscheidet nur danach. */
export type FareKind = "single" | "valuecard" | "pass" | "family" | "day" | "other";

/**
 * Fussweg-Etappen. EFA nutzt beide Codes: 99 fuer einen reinen Fussweg,
 * 100 fuer den Weg zur Haltestelle. Fuer sie gibt es keinen Fahrschein.
 */
const WALK_MODE_TYPES = new Set(["99", "100"]);

const isRide = (leg: Leg) => !WALK_MODE_TYPES.has(String(leg.modeType ?? ""));

/**
 * Einmalige Geraete-ID. Der Dienst verlangt sie im Kopf; ohne sie antwortet
 * er mit 400. Sie identifiziert keinen Nutzer, nur den Aufrufer — ein fester
 * Wert je Prozess genuegt.
 */
const DEVICE_ID = crypto.randomUUID();

interface RoutingTicket {
  _name?: string;
  _sku?: string;
  _priceLevels?: Array<{ _price?: number }>;
  price?: { value?: number; currency?: string };
}

/**
 * Ordnet einen Tarifnamen einer Anzeigegruppe zu. Reihenfolge der Pruefungen
 * ist wichtig: "Wertkarte" vor "Karte", "südtirolmobil Pass" vor allem anderen.
 */
export function fareCategory(name: string, sku = ""): FareKind {
  const n = name.toLowerCase();
  const s = sku.toLowerCase();
  if (s.includes("wertkarte") || n.includes("wertkarte")) return "valuecard";
  /* FamilyFlex vor dem allgemeinen Pass pruefen: der Name enthaelt beides. */
  if (n.includes("familyflex") || s.includes("50002")) return "family";
  if (s.includes("spass") || n.includes("pass flex")) return "pass";
  if (s.includes("einzelfahrschein") || s.includes("stadelttarif") || s.includes("stadttarif")) return "single";
  if (n.includes("einzelfahrschein") || n.includes("biglietto singolo")) return "single";
  if (s.includes("mobilcard") || n.includes("tageskarte") || n.includes("mobilcard")) return "day";
  return "other";
}

/** EFA-Format der Zeit: ISO-8601 mit Z. */
function efaTime(date?: string | null, time?: string | null): string {
  const d = date ?? new Date().toISOString().slice(0, 10);
  const t = time ?? "00:00";
  return `${d}T${t}:00.000Z`;
}

/**
 * Die Legs in EFA-Form zurueckschicken. Der Dienst verlangt in jeder Etappe
 * `points`, `mode` und `stopSeq` — ohne diese drei antwortet er mit 400.
 * Deshalb kommt hier die Roh-Etappe aus dem Mapper zum Einsatz, nicht die
 * aufbereitete Domaenform.
 */
function buildTripDetails(connection: Connection): unknown {
  /*
    Fusswege bleiben draussen: fuer sie gibt es keinen Fahrschein, und der
    Dienst rechnet nur ueber die Fahrtetappen. Alle uebrigen Etappen gehen
    unveraendert mit — siehe den Hinweis an `Leg.raw`.
  */
  const legs = connection.legs.filter(isRide).map((leg) => leg.raw).filter(Boolean);
  /*
    `itdFare` mitschicken: EFA's Tarifblock ist die Grundlage, aus der der
    Dienst die Zuzahlungen fuer den Suedtirol-Pass rechnet. Ohne ihn kommen
    nur Wertkarte, Einzelfahrschein und Mobilcard.
  */
  return { trips: [{ legs, itdFare: connection.itdFare, attrs: [] }] };
}

export interface FareResult {
  tickets: FareTicket[];
  /** Zone am Start, falls vorhanden — fuer die Fehlersuche. */
  originZone: string | null;
  destinationZone: string | null;
}

/**
 * Holt die Fahrpreise fuer eine Verbindung. Liefert eine leere Liste, wenn
 * der Dienst nicht antwortet oder die Zonen fehlen — ein fehlender Preis ist
 * kein Fehler der Verbindung, die Anzeige laesst die Zeile dann weg.
 */
export async function fetchFares(
  connection: Connection,
  locale: string,
): Promise<FareResult> {
  const originZone = connection.legs.find(isRide)?.departure?.tariffZone ?? null;
  const destinationZone =
    [...connection.legs].reverse().find(isRide)?.arrival?.tariffZone ?? null;

  const firstStop = connection.legs.find(isRide)?.departure;
  const lastStop = [...connection.legs].reverse().find(isRide)?.arrival;
  if (!originZone || !destinationZone || !firstStop?.id || !lastStop?.id) {
    return { tickets: [], originZone, destinationZone };
  }

  const body = {
    departureStationId: Number(firstStop.id),
    arrivalStationId: Number(lastStop.id),
    travelClass: "second",
    outwardTravelDate: {
      date: efaTime(firstStop.date, firstStop.planned),
      searchInterval: { before: 12, after: 12 },
      type: "departure",
    },
    tripDetails: buildTripDetails(connection),
  };

  try {
    const response = await fetch(`${TICKETING_BASE}/routing?language=${locale}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        /*
          Der Dienst prueft die Herkunft: ohne `Origin`/`Referer` auf
          suedtirolmobil.info liefert er nur Wertkarte, Einzelfahrschein und
          Mobilcard — MIT ihnen zusaetzlich die Zuzahlungen des Suedtirol-Pass.
          Gegenprobe: derselbe Body mit diesen beiden Kopfzeilen ergab 13
          Tickets statt 3 (27.10., Bozen–Meran).
        */
        Origin: "https://www.suedtirolmobil.info",
        Referer: "https://www.suedtirolmobil.info/",
        "app-version": CLIENT_VERSION,
        "content-language": locale === "de" ? "de-IT" : locale === "it" ? "it-IT" : "en-GB",
        "X-Client-Version": CLIENT_VERSION,
        "X-Device-Id": DEVICE_ID,
        /*
          Sprache der Ticketnamen. Sie geht als QUERY-Parameter, nicht als
          Header: `Accept-Language` ignoriert der Dienst (antwortet dann
          italienisch, weil das der Standard seiner Daten ist).
        */
        "Accept-Language": locale === "de" ? "de-IT" : locale === "it" ? "it-IT" : "en-GB",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return { tickets: [], originZone, destinationZone };

    const data = (await response.json()) as { tickets?: RoutingTicket[] };
    const tickets = (data.tickets ?? [])
      .map((t) => {
        const price = t.price?.value ?? t._priceLevels?.[0]?._price ?? null;
        return {
          name: t._name ?? "",
          sku: t._sku ?? "",
          price: price == null ? null : { value: price, currency: t.price?.currency ?? "EUR" },
          kind: fareCategory(t._name ?? "", t._sku ?? ""),
        } satisfies FareTicket;
      })
      .filter((t) => t.price !== null) // ohne Preis ist die Zeile wertlos
      .sort((a, b) => (a.price!.value === b.price!.value ? 0 : a.price!.value - b.price!.value));

    return { tickets, originZone, destinationZone };
  } catch {
    /* Netzfehler, Zeitueberschreitung: kein Preis, aber auch kein Abbruch. */
    return { tickets: [], originZone, destinationZone };
  }
}
