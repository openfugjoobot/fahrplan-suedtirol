import type { Connection, Leg, StopPoint } from "@/domain/connection";
import { derivePunctuality } from "@/domain/punctuality";
import { isMonitoredStatus } from "./dm";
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
  const ref = asWire(p.ref);
  return {
    name: str(p.name),
    platform: str(p.platformName).trim() || null,
    planned,
    realtime,
    date,
    // Fußwege haben keine Echtzeit: EFA spiegelt dort nur die Planzeit, ein
    // "pünktlich" wäre eine Aussage über etwas, das es nicht gibt.
    punctuality: walking ? { kind: "unknown" } : derivePunctuality(planned, realtime, delayMin, monitored),
    coords: str(ref.coords) || undefined,
    cancelled: Boolean(p.cancelled),
    usage,
  };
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
  const intermediateStops = parseSequence(leg.stopSeq).filter(
    (stop) => stop.name !== departure?.name && stop.name !== arrival?.name,
  );

  const path = str(leg.path).trim();
  return {
    line: str(mode.number).trim(),
    notices: mapNotices(leg.infos, "lineInfo"),
    product: str(mode.product || mode.name).trim(),
    symbol: str(mode.symbol).trim() || undefined,
    code: str(mode.code).trim() || undefined,
    destination: str(mode.destination).trim(),
    durationMin: num(leg.timeMinute) ?? 0,
    departure,
    arrival,
    intermediateStops,
    path: path || undefined,
    mot: mode.motType != null ? str(mode.motType) : undefined,
    // Fußwege tragen kein motType; ihr mode.type ist 99.
    modeType: mode.type != null ? str(mode.type) : undefined,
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
    KEIN active=0-Filter (entfernt am 25.10.): `active=0` + `desc=9999` markiert
    bei EFA nur die UNGERANKTE Zusatzverbindung aus `itOptionsActive` — das ist
    regelmäßig die nützlichste (z. B. Ankunft 07:25 für „ankommen bis 09:00").
    Die als störend gemeldete Nightliner-Verbindung (N301) trägt `active=None`
    und `desc=2`, wird von dem Filter also ohnehin nicht erfasst.
  */
  return arr(body.trips ?? body.trip)
    .map((rawTrip) => {
      const trip = asWire(rawTrip);
      const legs = arr(trip.legs ?? trip.leg).map(parseLeg);
      const first = legs[0];
      const last = legs.at(-1);
      return {
        depart: first?.departure?.realtime ?? first?.departure?.planned ?? null,
        arrive: last?.arrival?.realtime ?? last?.arrival?.planned ?? null,
        duration: durationFromLegs(legs),
        interchange: Math.max(0, legs.length - 1),
        legs,
        /*
          Meldungen an der VERBINDUNG (nicht an der Etappe): in echten Daten
          gefunden als Liste direkt hinter den Etappen (Mals -> Bozen, 24.10.26).
        */
        notices: mapNotices(trip.infos),
      };
    });
}
