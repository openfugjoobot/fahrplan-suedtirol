import type { Connection, Leg, StopPoint } from "@/domain/connection";
import { countInterchanges } from "@/domain/connection";
import { derivePunctuality } from "@/domain/punctuality";
import { isCancelledStatus, isMonitoredStatus } from "./dm";
import { arr, asWire, num, str } from "../wire";
import { mapNotices } from "./notices";
import { parseSequence } from "./tripStop";

/** EFA mode.type für Fußwege: 99 oder 100 — dort gibt es keine Echtzeit. */
const WALK_MODE_TYPES = new Set(["99", "100"]);

function parsePoint(
  point: unknown,
  usage?: string,
  walking = false,
  modeRealtime?: unknown,
  legStatus?: unknown,
): (StopPoint & { usage?: string }) | null {
  const p = asWire(point);
  if (!p || Object.keys(p).length === 0) return null;
  const dt = asWire(p.dateTime);
  const planned = str(dt.time) || null;
  const realtime = str(dt.rtTime) || null;
  // EFA liefert dd.mm.yyyy — in YYYY-MM-DD umwandeln für Vergleiche.
  const rawDate = str(dt.date).trim();
  const dateParts = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(rawDate);
  const date = dateParts ? `${dateParts[3]}-${dateParts[2]}-${dateParts[1]}` : null;
  const controlled = asWire(p.controlled);
  const delayMin = num(controlled.delayMinutes);
  /*
    In der Trip-Antwort steht die Prognose am Leg selbst:
    `legs[].realtimeStatus === "MONITORED"` (kann zusammengesetzt sein,
    z. B. "EXTRA_STOPS|MONITORED"). Fehlt es, gilt `leg.mode.realtime === "1"`.
    `rtTime` allein reicht nicht — EFA füllt es auch mit der Planzeit.
  */
  const legFlag = isMonitoredStatus(legStatus) || str(legStatus).trim() === "1";
  const modeFlag = str(modeRealtime).trim() === "1";
  const monitored = legFlag || modeFlag ? "1" : "0";
  const cancelled =
    Boolean(p.cancelled) || isCancelledStatus(p.realtimeStatus) || isCancelledStatus(legStatus);
  const ref = asWire(p.ref);
  return {
    id: str(ref.id).trim() || undefined,
    name: str(p.name),
    platform: str(p.platformName).trim() || null,
    planned,
    // Ein Ausfall hat keine Prognose; die Planzeit darf nicht als Echtzeit gelten.
    realtime: cancelled ? null : realtime,
    date,
    // Fußwege haben keine Echtzeit: EFA spiegelt dort nur die Planzeit, ein
    // "pünktlich" wäre eine Aussage über etwas, das es nicht gibt. Dasselbe
    // gilt für ausgefallene Fahrten.
    punctuality:
      walking || cancelled
        ? { kind: "unknown" }
        : derivePunctuality(planned, realtime, delayMin, monitored),
    coords: str(ref.coords) || undefined,
    cancelled,
    usage,
  };
}

/**
 * Gattungskürzel einer Etappe fürs Badge.
 *
 * EFA legt in `mode.symbol` normalerweise die Gattung ab ("REG", "EC"), bei
 * liniennummerierten Zügen aber die **Liniennummer**: Die Vinschgaubahn fährt
 * als Linie 250, dort steht `symbol: "250"` und erst `trainType: "R"` nennt die
 * Gattung (gemessen 25.12.26, Mals → Meran, Zug 7038). Ungeprüft durchgereicht
 * las das Badge "250" als Gattung und zeigte „250 7038" statt „R 7038".
 */
export function legSymbol(mode: Record<string, unknown>): string | undefined {
  const symbol = str(mode.symbol).trim();
  const trainType = str(mode.trainType).trim();
  // Eine reine Zahl ist eine Linie, keine Gattung.
  if (/^\d+$/.test(symbol)) return trainType || undefined;
  return symbol || trainType || undefined;
}

function parseLeg(raw: unknown): Leg {
  const leg = asWire(raw);
  const mode = asWire(leg.mode);
  const walking = WALK_MODE_TYPES.has(str(mode.type).trim());
  const points = arr(leg.points).map((point) =>
    parsePoint(asWire(point).point ?? point, undefined, walking, mode.realtime, leg.realtimeStatus),
  );
  const typed = points.filter((point): point is StopPoint & { usage?: string } => point !== null);
  const departure = typed.find((point) => point.usage === "departure") ?? typed[0] ?? null;
  const arrival = [...typed].reverse().find((point) => point.usage === "arrival") ?? typed.at(-1) ?? null;

  /*
    Zwischenhalte mit Zeit und Verspaetung: `stopSeq` traegt je Halt
    `ref.depDateTime`/`arrDateTime` plus `depDelay`/`arrDelay` und die
    Gueltigkeitsflags. Ohne diese Angaben zeigte die Detailansicht nur Namen.
  */
  const sequence = parseSequence(leg.stopSeq);

  /*
    Tarifzone an Start und Ziel haengen. `points[].ref` fuehrt keine Zone —
    sie steht nur in `stopSeq[]`, und dort sind Start und Ziel die ersten
    bzw. letzten Eintraege. Ohne Zone laesst sich beim Ticketing-Dienst kein
    Preis erfragen (siehe usecases/fares).
  */
  if (sequence.length > 0) {
    const firstZone = sequence[0]?.tariffZone;
    const lastZone = sequence[sequence.length - 1]?.tariffZone;
    if (departure && firstZone) departure.tariffZone = firstZone;
    if (arrival && lastZone) arrival.tariffZone = lastZone;
  }

  /*
    Zwischenhalte nur bei Fahrten mit Fahrzeug. Ein Fussweg (mode.type 99/100)
    hat keine Haltestellen: seine `stopSeq` enthaelt Start und Ziel, und wenn
    Start oder Ziel ueber eine Koordinate statt eine Haltestelle kommt, heisst
    der eine Punkt anders als `departure`/`arrival` — dann stand ein fremder
    Name als „Zwischenhalt" im Fussweg. Gemessen an Reischach -> Kartenpunkt:
    der Fussweg Vill -> Via Cavalese 19 trug den Startpunkt als Zwischenhalt.
  */
  const intermediateStops = walking
    ? []
    : sequence.filter(
        (stop) => stop.name !== departure?.name && stop.name !== arrival?.name,
      );

  const path = str(leg.path).trim();
  const diva = asWire(mode.diva);
  return {
    line: str(mode.number).trim(),
    notices: mapNotices(leg.infos, "lineInfo"),
    product: str(mode.product || mode.name).trim(),
    symbol: legSymbol(mode),
    code: str(mode.code).trim() || undefined,
    destination: str(mode.destination).trim(),
    durationMin: num(leg.timeMinute) ?? 0,
    departure,
    arrival,
    /*
      Fahrtkennung und Linien-Stateless stehen NUR unter `mode.diva`. Ohne sie
      kann der Fahrtbegleiter den Verlauf dieser Etappe nicht nachladen — die
      Punkte in `points[]` tragen sie nicht.
    */
    tripKey: str(diva.tripCode).trim() || undefined,
    lineStateless: str(diva.stateless).trim() || undefined,
    intermediateStops,
    path: path || undefined,
    mot: mode.motType != null ? str(mode.motType) : undefined,
    // Fußwege tragen kein motType; ihr mode.type ist 99.
    modeType: mode.type != null ? str(mode.type) : undefined,
    /*
      Die Roh-Etappe in EFA-Form. Der Ticketing-Dienst rechnet den Fahrpreis
      aus ihr und verlangt `points`, `mode` und `stopSeq` in genau dieser
      Gestalt — ohne sie antwortet er mit 400. Sie wird nicht angezeigt,
      sondern nur durchgereicht (siehe usecases/fares).
    */
    /*
      Die Etappe UNVERAENDERT durchreichen. Der Ticketing-Dienst verlangt
      genau die Felder, die EFA liefert — `controlled` (Echtzeit), `format`,
      `vAI`, `attrs` fehlten in einer handverlesenen Fassung, und ohne sie
      brach er mit 503 ab.
    */
    raw: (() => {
      /* Kopie ohne `infos`: die Meldungen braucht der Ticketing-Dienst nicht. */
      const kopie = { ...(leg as Record<string, unknown>) };
      delete kopie.infos;
      return kopie;
    })(),
  };
}

/** EFA duration is "HH:MM"; the UI shows it verbatim. */
function durationFromLegs(legs: Leg[]): string {
  const total = legs.reduce((sum, leg) => sum + (leg.durationMin || 0), 0);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function mapConnections(payload: unknown): Connection[] {
  const body = asWire(payload);
  /*
    Zusatzverbindungen ausblenden: EFA haengt je Suchlauf eine ungerankte
    Alternative an, erkennbar an `desc="-1"`. Sie hat keine Linie, keinen
    Umstieg und passt nicht zum Suchprofil — in der App stand sie als
    Geisterzeile zwischen echten Verbindungen (27.10., Bozen Stadtfahrt 12:56:
    Trip 6 mit leerer Linie zwischen den Treffern 1–5).

    Der frueher hier vermutete Filter auf `active=0` war ein Irrtum: dieses
    Feld kommt in der Antwort gar nicht vor. `desc` ist das verlaessliche
    Merkmal — die regulaeren Treffer tragen 1..n nach Rang.
  */
  return arr(body.trips ?? body.trip)
    .filter((rawTrip) => str(asWire(rawTrip).desc) !== "-1")
    .map((rawTrip) => {
      const trip = asWire(rawTrip);
      const legs = arr(trip.legs ?? trip.leg).map(parseLeg);
      const first = legs[0];
      const last = legs.at(-1);
      return {
        depart: first?.departure?.realtime ?? first?.departure?.planned ?? null,
        arrive: last?.arrival?.realtime ?? last?.arrival?.planned ?? null,
        duration: durationFromLegs(legs),
        interchange: countInterchanges(legs),
        legs,
        /*
          Meldungen an der VERBINDUNG (nicht an der Etappe): in echten Daten
          gefunden als Liste direkt hinter den Etappen (Mals -> Bozen, 24.10.26).
        */
        notices: mapNotices(trip.infos),
        /* Fuer die Fahrpreisabfrage: der Pass-Zuschlag haengt an diesem Block. */
        itdFare: trip.itdFare,
      };
    });
}
