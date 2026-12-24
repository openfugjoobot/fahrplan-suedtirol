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
import { isRideLeg } from "@/domain/connection";
import type { FareTicket, FareResult, FareKind } from "@/domain/fare";
import type { SearchOptions } from "@/domain/searchOptions";
import { cache, TTL } from "../cache";
import { searchConnections } from "./connections";
import { efaLanguage, type Locale } from "@/i18n/config";

// Re-Export für bestehende Importe aus dem Use-Case.
export type { FarePrice, FareTicket, FareKind, FareResult } from "@/domain/fare";

const TICKETING_BASE = "https://ticketing.services.sta.mobi";

/** Der Dienst erwartet genau diese Version im Kopf, sonst antwortet er 400. */
const CLIENT_VERSION = "3.87.4";

/**
 * Eine Etappe mit Fahrzeug — `isRideLeg` aus der Domaene, damit Anzeige
 * (Umstiege) und Fahrpreis dieselbe Grenze ziehen.
 */
const isRide = (leg: Leg) => isRideLeg(leg);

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

/**
 * EFA-Format der Zeit: ISO-8601 mit Z.
 *
 * Nutzt die Fahrplan-Zeitzone (Europe/Rome), NICHT UTC.
 * `new Date().toISOString()` wäre UTC — im Winter eine Stunde daneben,
 * im Sommer zwei. Der Ticketing-Dienst erwartet lokale Zeiten.
 */
import { efaDate, efaTime as zoneEfaTime } from "@/lib/zone";

function efaTime(date?: string | null, time?: string | null): string {
  if (date && time) return `${date}T${time}:00.000Z`;
  // Fallback: aktuelle Zeit in der Fahrplan-Zeitzone.
  const now = new Date();
  const d = date ?? `${efaDate(now).slice(0, 4)}-${efaDate(now).slice(4, 6)}-${efaDate(now).slice(6, 8)}`;
  const t = time ?? `${zoneEfaTime(now).slice(0, 2)}:${zoneEfaTime(now).slice(2, 4)}`;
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
      // ohne Preis ist die Zeile wertlos
      .filter((t): t is FareTicket & { price: NonNullable<FareTicket["price"]> } => t.price !== null)
      .sort((a, b) => a.price.value - b.price.value);

    return { tickets, originZone, destinationZone };
  } catch {
    /* Netzfehler, Zeitueberschreitung: kein Preis, aber auch kein Abbruch. */
    return { tickets: [], originZone, destinationZone };
  }
}

/**
 * Fahrpreise zur `index`-ten Verbindung einer Suche.
 *
 * Der Aufrufer kennt nur Start, Ziel, Zeit und Index — die Verbindung selbst
 * wird hier erneut geholt (kommt aus dem Cache) und daraus der Preis erfragt.
 * So muss die Verbindung nicht als JSON durch die URL wandern.
 *
 * Der Preis haengt an der konkreten Verbindung (Etappen, Zonen), deshalb
 * stehen Start, Ziel, Zeit und Index im Cache-Schluessel.
 */
export async function getFares(input: {
  from: string;
  to: string;
  via?: string | null;
  /** EFA-Format: YYYYMMDD. */
  date: string;
  /** EFA-Format: HHMM. */
  time: string;
  arrival: boolean;
  /** Welche der gefundenen Verbindungen (Index in der Liste). */
  index: number;
  locale: Locale;
  /** Dieselben Optionen wie die Suche, sonst zeigt `index` auf eine andere Fahrt. */
  options?: SearchOptions;
}): Promise<FareResult> {
  const result = await searchConnections({
    from: input.from,
    to: input.to,
    via: input.via ?? null,
    date: input.date,
    time: input.time,
    arrival: input.arrival,
    language: efaLanguage(input.locale),
    options: input.options,
  });
  const connection = result.connections[input.index];
  // Kein Treffer an dieser Stelle: leere Liste, kein Fehler — der Aufrufer
  // zeigt dann eben keinen Preis.
  if (!connection) return { tickets: [], originZone: null, destinationZone: null };

  return cache.wrap(
    `fare:${input.from}:${input.to}:${input.via ?? ""}:${input.date}:${input.time}:${input.arrival}:${input.index}:${input.locale}:${JSON.stringify(input.options ?? {})}`,
    TTL.connections,
    () => fetchFares(connection, input.locale),
  );
}
