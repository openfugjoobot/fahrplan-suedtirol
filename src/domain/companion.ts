import type { Connection, Leg, StopPoint, TripStop } from "./connection";
import { isRideLeg } from "./connection";
import type { Departure } from "./departure";
import type { Notice } from "./notice";
import { metersBetween, parseCoords } from "./geo";

/**
 * Weiterleitung: die Rechnung steht in `domain/geo.ts`, damit `parseCoords`
 * und Entfernung an einer Stelle liegen. Der Pfad `@/domain/companion`
 * bleibt fuer die Aufrufer bestehen.
 */
export { metersBetween };

/**
 * Fahrtbegleiter: ein reiner Zustandsautomat.
 * Die Domäne kennt weder EFA noch React noch die Uhr. Sie bekommt einen Plan
 * (die Fahrt, die jemand fahren will) und eine Beobachtung (Halte mit
 * Echtzeit, optional die eigene Position, Meldungen). Heraus kommen der neue
 * Zustand und die Ereignisse, die gemeldet werden müssen.
 * Damit ist die gesamte Logik mit Fixtures testbar — auch die Fälle, die man
 * auf der Straße nur schwer nachstellen kann (verpasster Anschluss, Ausfall
 * mitten in der Fahrt).
 */
export type CompanionPhase =
  | "before-boarding"
  | "riding"
  | "waiting-transfer"
  | "done"
  | "cancelled";

export type CompanionEventKind =
  | "board-soon"
  | "board-now"
  | "boarded"
  | "alight-soon"
  | "transfer"
  | "transfer-soon"
  | "transfer-risk"
  | "arrived"
  | "delay"
  | "cancelled"
  | "platform-change"
  | "notice"
  | "missed";

export interface CompanionStopRef {
  id?: string;
  name: string;
  platform?: string | null;
  planned?: string | null;
  coords?: string;
  /** Die Fahrt bedient diesen Halt nicht (EFA `NO_CALL_AT_STOP`). */
  skipped?: boolean;
}

export interface CompanionLeg {
  /** Position in `plan.legs` — bleibt auch nach Umstiegen stabil. */
  index: number;
  line: string;
  direction: string;
  product: string;
  mot?: string;
  /**
   * EFA `mode.type` (`6` = Regionalzug, `3`/`5`/`7` = Bus, `8` = Seilbahn).
   * Ohne dieses Feld faellt die Gattungsfarbe auf `mot` zurueck — und in der
   * Trip-Antwort fehlt `motType` oft, weshalb Zuege dann busblau wurden.
   */
  modeType?: string;
  /** EFA `mode.code` — `17` ist der Ersatzbus. */
  code?: string;
  /** EFA `mode.symbol` (z. B. "REG"). */
  symbol?: string;
  /**
   * Fussweg statt Fahrt. Fusswege sind Etappen: sie werden vor dem Start
   * angekuendigt, haben eine Zielhaltestelle und eine Umstiegszeit — nur
   * keine Echtzeit und keinen `tripKey`.
   */
  walk?: boolean;
  /** EFA `tripCode`; fehlt er, kann der Server diese Etappe nicht verfolgen. */
  tripKey?: string;
  /** EFA `stateless` der Linie. */
  lineStateless?: string;
  /** Datum der Etappe (YYYY-MM-DD) — EFA braucht es für den Verlauf. */
  date?: string;
  from: CompanionStopRef;
  to: CompanionStopRef;
  /**
   * Alle Halte der Etappe von Start bis Ziel. Bei der aktiven Etappe ersetzt
   * der Live-Verlauf diese Liste; fuer die anderen Etappen ist sie die einzige
   * Quelle (der Server laedt nicht jede Etappe vorab nach).
   */
  stops?: CompanionStopRef[];
  /**
   * EFA-Fahrspur der Etappe ("lon,lat lon,lat ..."). Damit zeichnet die Karte
   * den Strassenverlauf — ohne sie bliebe nur die Luftlinie zwischen Halten.
   * Bei der aktiven Etappe wird sie vom Live-Verlauf ergaenzt/ersetzt.
   */
  path?: string;
  /**
   * Meldungen, die EFA an diese Etappe haengt (Bauarbeiten, Umleitung,
   * Fussballspiel …). Der Begleiter zeigt sie als eigene Sektion — vorher
   * waren sie nur in den Verbindungsdetails zu sehen.
   */
  notices?: Notice[];
}

export interface CompanionPlan {
  id: string;
  createdAt: number;
  origin: { id?: string; name: string };
  destination: { id?: string; name: string };
  legs: CompanionLeg[];
  /** Vorlauf für „in N Minuten einsteigen". */
  leadMinutes: number;
  /** Ab wie vielen Halten vor dem Ziel „aussteigen" gemeldet wird. */
  alightStopsBefore: number;
  /**
   * Meldungen, die schon an der Verbindung hingen. Sie gelten beim Start als
   * gesehen — sonst käme direkt nach dem Start ein Schwall alter Meldungen.
   */
  noticeKeys: string[];
}

export interface CompanionObservation {
  /** Epoch-Millisekunden. */
  now: number;
  /** Uhrzeit in Europe/Rome als Minuten seit Mitternacht. */
  clockMin: number;
  /** Halte der aktiven Etappe, mit Echtzeit je Halt. */
  stops: TripStop[];
  /** Eigene Position — nur im Browser vorhanden, nie auf dem Server. */
  position?: { lat: number; lon: number; accuracy?: number | null } | null;
  /** Fahrt fällt laut EFA aus. */
  cancelled?: boolean;
  /** Aktueller Steig am Einstiegshalt (nur vor dem Einsteigen aussagekräftig). */
  platform?: string | null;
  /** Neue Meldungen an der Fahrt/Verbindung. */
  notices?: Notice[];
  /**
   * Korrektur durch den Fahrgast. Wird genau einmal angewendet; der Aufrufer
   * speichert den neuen Zustand, deshalb wiederholt er sich nicht.
   */
  manual?: "boarded" | "alighted" | "not-boarded" | null;
  /**
   * Nur die Ortung auswerten. Kommt bei jedem frischen GPS-Fix, also oft
   * zwischen zwei EFA-Abrufen. Dann zaehlen ausschliesslich die Geofence-
   * Wechsel (Fangradius betreten/verlassen); zeitgesteuerte Meldungen und der
   * Zeit-Fallback bleiben dem regulären Takt vorbehalten. Sonst wuerde ein
   * Fix mit veralteten Planzeiten zu frueh „eingestiegen" melden.
   */
  positionOnly?: boolean;
}

export type CompanionEventData = Record<string, string | number | null>;

export interface CompanionEvent {
  /** Stabiler Schlüssel: dasselbe Ereignis feuert nie zweimal. */
  key: string;
  kind: CompanionEventKind;
  legIndex: number;
  at: number;
  data: CompanionEventData;
}

export interface CompanionState {
  planId: string;
  phase: CompanionPhase;
  legIndex: number;
  /** Höchster erreichter Halt der aktiven Etappe (Index in der Halteliste). */
  progressIndex: number;
  /** Letzte gemessene Entfernung zum Ein-/Ausstiegshalt (Ortung, Meter). */
  lastFromDistanceM: number | null;
  lastToDistanceM: number | null;
  /**
   * Erster Fix im Fangradius des Zielhalts (Epoch-Millisekunden). Ab
   * `COMPANION.arriveDwellMs` darin gilt der Halt als erreicht. Nur im Geraet:
   * der Wert kommt aus der Ortung und geht nie an den Server.
   */
  atToSince?: number | null;
  /**
   * Zeitpunkt der „Fahrt verpasst"-Meldung fuer die laufende Etappe. Danach
   * zaehlt das Weggehen vom Halt nicht mehr als Einstieg. Nur im Geraet.
   */
  missedAt?: number | null;
  /** Zuletzt gemeldete Verspätung — für die Schwellen. */
  lastDelayMin: number | null;
  /** Ankunft am Umstiegshalt (Minuten seit Mitternacht) für das Anschlussrisiko. */
  lastArrivalMin: number | null;
  /** Bereits gemeldete Ereignisse (Schlüssel → Zeit). */
  sent: Record<string, number>;
  updatedAt: number;
  revision: number;
}

/**
 * Schwellen an EINER Stelle. Sie sind bewusst konservativ: lieber eine
 * Meldung zu spät als im Minutentakt.
 */
export const COMPANION = {
  /** Vorlauf für „in N Minuten einsteigen". */
  leadMinutes: 5,
  /** Ab wie vielen Halten vor dem Ziel „aussteigen" kommt. */
  alightStopsBefore: 2,
  /** Nach so vielen Minuten ohne Widerspruch gilt der Einstieg als erfolgt. */
  boardGraceMin: 2,
  /** So lange nach dem Einstieg gilt „noch am Halt" als verpasst. */
  missedAfterMin: 3,
  /** Radius um einen Halt, in dem man als „dort" gilt. */
  stopRadiusM: 60,
  /** Ab dieser Entfernung gilt ein Halt als verlassen (Hysterese). */
  leaveFactor: 1.6,
  /**
   * So lange muss man im Fangradius des Zielhalts bleiben, damit die Etappe
   * als erreicht gilt. Ein einzelner Fix im Vorbeifahren soll die Fahrt
   * nicht abschliessen; wer aussteigt oder wartet, bleibt laenger stehen
   */
  arriveDwellMs: 15_000,
  /** Abstand, ab dem man eindeutig nicht mehr im Fahrzeug sitzt. */
  vehicleRadiusM: 60,
  /** Kleinster Umsteigepuffer, unter dem gewarnt wird. */
  transferMinMin: 1,
  /** Verspätungsstufen (Minuten) — je Stufe höchstens eine Meldung. */
  delayBands: [3, 5, 10, 15, 30],
} as const;

/** "07:35" → 455. */
export function clockMinutes(clock: string | null | undefined): number | null {
  if (!clock) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

/** Differenz zweier Uhrzeiten mit Mitternachts-Rollover, in Minuten. */
export function clockDelta(a: number, b: number): number {
  let delta = a - b;
  if (delta < -720) delta += 1440;
  if (delta > 720) delta -= 1440;
  return delta;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Kalendertage zwischen zwei `YYYY-MM-DD` (später minus früher). */
function dayDistance(from: string, to: string): number | null {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / DAY_MS);
}

/**
 * Etappe liegt hinter uns: ihr Plandatum ist vorbei.
 * Ohne diese Prüfung würde die reine Uhrzeit-Auswertung einen Plan von
 * vorgestern am Folgetag als „heute" weiterlaufen lassen — genau so kam ein
 * Begleiter vom 22.12. sechs Tage später wieder in den Server-Store.
 * Eine Fahrt über Mitternacht (Ankunft nach 00:00) läuft bis zu ihrer
 * geplanten Ankunft weiter; „gestern" allein beendet sie nicht.
 * Pläne ohne Datum (älterer Stand) bleiben unangetastet.
 */
export function companionLegOver(
  leg: CompanionLeg,
  localDate: string,
  clockMin: number | null,
): boolean {
  if (!leg.date) return false;
  const days = dayDistance(leg.date, localDate);
  if (days == null || days <= 0) return false;
  if (days >= 2) return true;
  const departure = clockMinutes(leg.from.planned);
  const arrival = clockMinutes(leg.to.planned);
  const overnight = departure != null && arrival != null && arrival < departure;
  if (!overnight) return true;
  return clockMin != null && clockMin >= arrival;
}

function stopRefOf(point: StopPoint | null, fallback?: CompanionStopRef): CompanionStopRef | null {
  if (!point) return fallback ?? null;
  return {
    id: point.id,
    name: point.name,
    platform: point.platform,
    planned: point.planned,
    coords: point.coords,
  };
}

/**
 * Verbindung → Begleiter-Plan. Fusswege bleiben Etappen: sie werden vor dem
 * Start angekuendigt und enden an einer Haltestelle (Ziel + Umstiegszeit).
 * Nur Etappen ohne Start oder Ziel fallen weg — ohne Haltestellen gibt es
 * nichts zu begleiten, dann `null`.
 */
export function planFromConnection(
  connection: Connection,
  options: { id: string; createdAt: number; leadMinutes?: number; alightStopsBefore?: number },
): CompanionPlan | null {
  const usable = connection.legs.filter(
    (leg): leg is Leg => Boolean(leg.departure && leg.arrival),
  );
  if (usable.length === 0) return null;

  const legs: CompanionLeg[] = usable.map((leg, index) => {
    const from = stopRefOf(leg.departure);
    const to = stopRefOf(leg.arrival);
    if (!from || !to) throw new Error("Begleiter: Etappe ohne Start oder Ziel");
    const walk = !isRideLeg(leg);
    const intermediate: CompanionStopRef[] = walk
      ? []
      : leg.intermediateStops.map((stop) => ({
          id: stop.id,
          name: stop.name,
          planned: stop.time,
          platform: stop.platform ?? null,
          coords: stop.coords,
          skipped: stop.skipped,
        }));
    return {
      index,
      line: leg.line,
      direction: leg.destination,
      product: leg.product,
      mot: leg.mot,
      modeType: leg.modeType,
      code: leg.code,
      symbol: leg.symbol,
      walk,
      path: leg.path,
      tripKey: leg.tripKey,
      lineStateless: leg.lineStateless,
      date: leg.departure?.date ?? undefined,
      from,
      to,
      stops: [from, ...intermediate, to],
      ...(leg.notices?.length ? { notices: leg.notices } : {}),
    };
  });

  const first = legs[0];
  const last = legs[legs.length - 1];
  // Der Aufrufer hat oben schon auf leere Etappen geprueft; hier steht es noch
  // einmal, damit der Typ es weiss (und ein spaeterer Umbau es nicht verliert).
  if (!first || !last) return null;
  const noticeKeys = connection.legs
    .flatMap((leg) => leg.notices ?? [])
    .map(noticeKey);

  return {
    id: options.id,
    createdAt: options.createdAt,
    origin: { id: first.from.id, name: first.from.name },
    destination: { id: last.to.id, name: last.to.name },
    legs,
    leadMinutes: options.leadMinutes ?? COMPANION.leadMinutes,
    alightStopsBefore: options.alightStopsBefore ?? COMPANION.alightStopsBefore,
    noticeKeys,
  };
}

/**
 * Schluessel einer Meldung — die Identitaet, an der „schon gemeldet" haengt.
 *
 * Bewusst ein Praefix des Textes und keine EFA-ID: die Fahrt-Hinweise im
 * Trip-Request tragen keine (`hints.hint` hat nur `infoText`, `code`, `type`,
 * `url`; `code` ist fahrtspezifisch wie „apb03200SH_InfoCall5_66000210_1",
 * also keine Meldungsidentitaet). Nur der Meldungs-Feed (`addinfo`) hat eine
 * `infoID`, und der speist diese Ereignisse nicht.
 *
 * Folge, die wir in Kauf nehmen: formuliert EFA eine Meldung um, aendert sich
 * der Schluessel und die Meldung gilt als neu. Der Text ist die einzige
 * Identitaet, die es gibt — und 40 Zeichen reichen, um zwei Meldungen
 * derselben Fahrt auseinanderzuhalten, ohne den ganzen HTML-Block im Plan zu
 * speichern.
 *
 * Der Praefix ist Teil des gespeicherten Plans (`plan.noticeKeys`). Wer ihn
 * aendert, laesst laufende Begleiter ihre Meldungen einmal erneut schicken.
 */
export function noticeKey(notice: Notice): string {
  return `notice:${notice.title}|${notice.html.slice(0, 40)}`;
}

/**
 * Abfahrt → Begleiter-Plan fuer EINE Fahrt. Fuer den Fahrzeugverlauf einer
 * Abfahrt gibt es keine Verbindung mit Etappen; das Ziel kommt aus dem
 * Verlauf (`nextStops`) oder wenigstens dem angezeigten Fahrtziel.
 */
export function planFromDeparture(
  departure: Departure,
  options: { id: string; createdAt: number; leadMinutes?: number; alightStopsBefore?: number },
): CompanionPlan | null {
  if (!departure.stopId || !departure.tripKey || !departure.lineStateless) return null;
  const next = departure.nextStops ?? [];
  const last = next[next.length - 1];
  const from: CompanionStopRef = {
    id: departure.stopId,
    name: departure.stopName ?? departure.destination,
    platform: departure.platform,
    planned: departure.planned,
    coords: departure.stopCoords,
  };
  const to: CompanionStopRef = {
    id: last?.id,
    name: last?.name ?? departure.destination,
    platform: last?.platform ?? null,
    planned: last?.time ?? null,
    coords: last?.coords,
  };
  const stops: CompanionStopRef[] = [
    from,
    ...next
      .slice(0, last ? next.length - 1 : 0)
      .map((stop) => ({
        id: stop.id,
        name: stop.name,
        planned: stop.time,
        platform: stop.platform ?? null,
        coords: stop.coords,
      })),
    to,
  ];
  return {
    id: options.id,
    createdAt: options.createdAt,
    origin: { id: departure.stopId, name: departure.stopName ?? departure.destination },
    destination: { id: last?.id, name: departure.destination },
    legs: [
      {
        index: 0,
        line: departure.line,
        direction: departure.destination,
        product: departure.product,
        mot: departure.mot,
        tripKey: departure.tripKey,
        lineStateless: departure.lineStateless,
        date: departure.date ?? undefined,
        from,
        to,
        stops,
        ...(departure.notices?.length ? { notices: departure.notices } : {}),
      },
    ],
    leadMinutes: options.leadMinutes ?? COMPANION.leadMinutes,
    alightStopsBefore: options.alightStopsBefore ?? COMPANION.alightStopsBefore,
    noticeKeys: (departure.notices ?? []).map(noticeKey),
  };
}

export function initialCompanionState(plan: CompanionPlan, now: number): CompanionState {
  const sent: Record<string, number> = {};
  for (const key of plan.noticeKeys) sent[key] = now;
  return {
    planId: plan.id,
    phase: plan.legs.length > 0 ? "before-boarding" : "done",
    legIndex: 0,
    progressIndex: 0,
    lastFromDistanceM: null,
    lastToDistanceM: null,
    atToSince: null,
    missedAt: null,
    lastDelayMin: null,
    lastArrivalMin: null,
    sent,
    updatedAt: now,
    revision: 0,
  };
}

/**
 * Wahr, sobald die Fahrt des Begleiters begonnen hat (Einstieg bestaetigt
 * oder automatisch erkannt). Vorher (`before-boarding`) bleibt die Ortung aus;
 * mit dem Fahrtbeginn gilt wieder die normale Ortungs-/Schalter-Logik.
 */
export function companionJourneyStarted(
  state: CompanionState | null | undefined,
): boolean {
  return state?.phase === "riding" || state?.phase === "waiting-transfer";
}

/** Index eines Halts im Verlauf, zuerst ueber die ID, dann ueber den Namen. */
export function stopIndexOf(stops: TripStop[], ref: CompanionStopRef, from = 0): number {
  if (stops.length === 0) return -1;
  if (ref.id) {
    for (let index = from; index < stops.length; index += 1) {
      if (stops[index]?.id === ref.id) return index;
    }
  }
  for (let index = from; index < stops.length; index += 1) {
    if (stops[index]?.name === ref.name) return index;
  }
  return -1;
}

/** Planzeit eines Halts plus Verspätung, als Minuten seit Mitternacht. */
function actualMinutes(stop: TripStop | undefined): number | null {
  if (!stop) return null;
  const planned = clockMinutes(stop.time);
  if (planned == null) return null;
  return planned + (stop.delayMin ?? 0);
}

/**
 * "HH:MM" um Minuten verschieben (Vorzeichen erlaubt).
 * Dieselbe Rechnung stand dreimal im Code: als „statt 17:25" im
 * Begleiter-Text, beim Abbilden der Fahrt auf den Plan und in der Ansicht.
 * Eine fehlende oder unlesbare Uhrzeit ergibt `null` — der Aufrufer
 * entscheidet, was er dann zeigt, statt 00:00 zu behaupten.
 */
export function shiftClock(
  clock: string | null | undefined,
  minutes: number | null | undefined,
): string | null {
  const total = clockMinutes(clock);
  if (total == null || minutes == null || !Number.isFinite(minutes)) return null;
  return clockFromMinutes(total + minutes);
}

/** Minuten seit Mitternacht zurueck in "HH:MM". */
function clockFromMinutes(total: number): string {
  const minutes = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Uhrzeit fuer Meldungen: die tatsaechliche Zeit inklusive Verspaetung.
 * Vorher stand in „neue Zeit 15:56" die Planzeit, obwohl der Halt mit +5
 * erst um 16:01 erreicht wird.
 */
function actualClock(stop: TripStop | undefined, fallback?: string | null): string | null {
  const minutes = actualMinutes(stop) ?? clockMinutes(fallback);
  return minutes == null ? null : clockFromMinutes(minutes);
}

function bandFor(delay: number | null): number {
  if (delay == null || delay < COMPANION.delayBands[0]) return 0;
  let band = 0;
  for (const value of COMPANION.delayBands) if (delay >= value) band = value;
  return band;
}

/**
 * Fangbereich um einen Halt: mindestens 60 m, bei ungenauer Ortung groesser
 * (1,5-fache Genauigkeit). Dieselbe Grenze nutzt der Reducer fuers Ein- und
 * Aussteigen — die Karte zeichnet sie nur sichtbar nach.
 */
export function companionStopRadius(accuracy: number | null | undefined): number {
  const measured = typeof accuracy === "number" && Number.isFinite(accuracy) ? accuracy : 0;
  return Math.max(COMPANION.stopRadiusM, measured * 1.5);
}

/**
 * Sichtbarer Fangbereich des Fahrtbegleiters fuer die Karte.
 * Vor dem Einsteigen liegt der Fangbereich am Einstiegshalt (aus dem der
 * Reducer den Einstieg erkennt), beim Fahren am Ausstiegshalt (Ankunft am
 * Ziel/Umstieg). Er nutzt denselben Radius wie der Reducer, damit man auf der
 * Karte sieht, ob die Ortung gross genug ist. `inside` ist wahr, sobald die
 * eigene Position im Fangbereich liegt.
 */
export interface CompanionGeofence {
  /** Aktiver Fanghalt (Einstieg/Ausstieg) oder jeder andere Halt der Route. */
  target: "from" | "to" | "stop";
  stopName: string;
  lat: number;
  lon: number;
  radiusM: number;
  inside: boolean;
}

export function companionGeofence(
  plan: CompanionPlan | null | undefined,
  state: CompanionState | null | undefined,
  position?: { lat: number; lon: number; accuracy?: number | null } | null,
): CompanionGeofence | null {
  if (!plan || !state) return null;
  if (state.phase === "done" || state.phase === "cancelled") return null;
  const leg = plan.legs[state.legIndex];
  if (!leg) return null;
  const target = state.phase === "riding" ? "to" : "from";
  const stop = target === "from" ? leg.from : leg.to;
  const coords = parseCoords(stop.coords);
  if (!coords) return null;
  const radiusM = companionStopRadius(position?.accuracy);
  return {
    target,
    stopName: stop.name,
    lat: coords.lat,
    lon: coords.lon,
    radiusM,
    inside: position ? metersBetween(position, coords) <= radiusM : false,
  };
}

/**
 * Fangbereiche ALLER Halte der Begleiter-Route — fuer die Karten-Ebene.
 * Jeder Halt mit Koordinaten bekommt denselben Radius wie die Erkennung
 * (`companionStopRadius`); der aktive Ein-/Ausstiegshalt bleibt als `from`
 * bzw. `to` markiert, alle anderen als `stop`. Doppelte Halte (Umstieg)
 * erscheinen nur einmal.
 */
export function companionStopRadii(
  plan: CompanionPlan | null | undefined,
  state: CompanionState | null | undefined,
  position?: { lat: number; lon: number; accuracy?: number | null } | null,
): CompanionGeofence[] {
  if (!plan || !state) return [];
  if (state.phase === "done" || state.phase === "cancelled") return [];
  const activeLeg = plan.legs[state.legIndex];
  if (!activeLeg) return [];
  const activeTarget = state.phase === "riding" ? "to" : "from";
  const targetStop = activeTarget === "to" ? activeLeg.to : activeLeg.from;
  const radiusM = companionStopRadius(position?.accuracy);
  const byKey = new Map<string, CompanionGeofence>();

  const add = (stop: CompanionStopRef, legIndex: number) => {
    const coords = parseCoords(stop.coords);
    if (!coords) return;
    const key = stop.id ? `id:${stop.id}` : `xy:${coords.lat.toFixed(5)},${coords.lon.toFixed(5)}`;
    const isTarget =
      legIndex === activeLeg.index &&
      ((targetStop.id != null && stop.id === targetStop.id) ||
        stop.name === targetStop.name);
    const existing = byKey.get(key);
    if (existing && !isTarget) return;
    byKey.set(key, {
      target: isTarget ? activeTarget : "stop",
      stopName: stop.name,
      lat: coords.lat,
      lon: coords.lon,
      radiusM,
      inside: position ? metersBetween(position, coords) <= radiusM : false,
    });
  };

  for (const leg of plan.legs) {
    const stops = leg.stops?.length ? leg.stops : [leg.from, leg.to];
    for (const stop of stops) add(stop, leg.index);
  }
  add(targetStop, activeLeg.index);
  return [...byKey.values()];
}

/**
 * Zustand fortschreiben.
 * Der Reducer ist absichtlich frei von Zeit- und Netzaufrufen: `now` und
 * `clockMin` kommen von außen, damit Tests dieselbe Minute beliebig oft
 * abspielen können.
 */
export function reduceCompanion(
  state: CompanionState,
  plan: CompanionPlan,
  observation: CompanionObservation,
): { state: CompanionState; events: CompanionEvent[] } {
  const leg = plan.legs[state.legIndex];
  if (!leg) return { state, events: [] };
  if (state.phase === "done" || state.phase === "cancelled") return { state, events: [] };

  const events: CompanionEvent[] = [];
  const sent = { ...state.sent };
  const positionOnly = observation.positionOnly === true;
  const next: CompanionState = {
    ...state,
    updatedAt: observation.now,
    revision: state.revision + 1,
  };

  /*
    Kennung der Linie mitgeben: Nummer (`line`) plus die Rohdaten der Gattung.
    Die Domäne entscheidet nicht, wie das geschrieben wird — „Zug R 23004"
    statt „Linie 23004" baut `lib/companionText.ts`, und zwar an EINER Stelle
    für Browser und Push. Ohne diese Felder kannte der Meldungstext nur die
    nackte Nummer.
  */
  const lineInfo = (target: CompanionLeg, prefix = ""): CompanionEventData => ({
    [`${prefix}symbol`]: target.symbol ?? null,
    [`${prefix}product`]: target.product,
    [`${prefix}mot`]: target.mot ?? null,
    [`${prefix}modeType`]: target.modeType ?? null,
    [`${prefix}code`]: target.code ?? null,
  });

  /*
    Ein Ereignis, das eine Linie nennt, bekommt die Gattung automatisch dazu:
    `line` meint die eigene Etappe, `nextLine` die folgende (Umstieg). So muss
    kein Aufruf daran denken, und die Meldung kennt immer die Gattung.
  */
  const emit = (kind: CompanionEventKind, detail: string, data: CompanionEventData): void => {
    const key = `${plan.id}:${leg.index}:${kind}:${detail}`;
    if (sent[key]) return;
    sent[key] = observation.now;
    const following = plan.legs[leg.index + 1];
    const gattung: CompanionEventData = {
      ...("line" in data ? lineInfo(leg) : {}),
      ...("nextLine" in data && following ? lineInfo(following, "next") : {}),
    };
    events.push({
      key,
      kind,
      legIndex: leg.index,
      at: observation.now,
      data: { ...data, ...gattung },
    });
  };

  const fromIndex = stopIndexOf(observation.stops, leg.from);
  const toIndex = stopIndexOf(observation.stops, leg.to, Math.max(0, fromIndex));
  const fromStop = fromIndex >= 0 ? observation.stops[fromIndex] : undefined;
  const toStop = toIndex >= 0 ? observation.stops[toIndex] : undefined;

  const position = observation.position ?? null;
  const fromCoords = parseCoords(leg.from.coords ?? fromStop?.coords);
  const toCoords = parseCoords(leg.to.coords ?? toStop?.coords);
  const fromDistance =
    position && fromCoords ? metersBetween(position, fromCoords) : null;
  const toDistance = position && toCoords ? metersBetween(position, toCoords) : null;
  const radius = companionStopRadius(position?.accuracy);
  const wasAtFrom =
    next.lastFromDistanceM != null && next.lastFromDistanceM <= radius;
  const wasAtTo = next.lastToDistanceM != null && next.lastToDistanceM <= radius;

  // ---------------------------------------------------------- Ausfall
  if (observation.cancelled) {
    emit("cancelled", "trip", {
      line: leg.line,
      time: leg.from.planned ?? fromStop?.time ?? null,
      stop: leg.from.name,
    });
    next.phase = "cancelled";
    next.sent = sent;
    return { state: next, events };
  }

  // ------------------------------------------------------ manuelle Korrektur
  if (observation.manual === "not-boarded") {
    next.phase = "before-boarding";
    // Ohne Fix bleibt der zuletzt bekannte Abstand stehen: sonst ginge das
    // Wissen „wir standen am Halt" beim naechsten Verlassen verloren.
    next.lastFromDistanceM = fromDistance ?? state.lastFromDistanceM;
    next.atToSince = null;
    // Eigene Korrektur: die automatische Einstiegserkennung darf wieder greifen.
    next.missedAt = null;
    next.sent = sent;
    return { state: next, events };
  }
  if (observation.manual === "boarded") {
    emit("boarded", "manual", {
      line: leg.line,
      to: leg.to.name,
      time: toStop?.time ?? leg.to.planned ?? null,
      walk: leg.walk ? 1 : null,
    });
    next.phase = "riding";
    // Einstiegshalt ist der Ausgangspunkt — kein vorher hochgezaehlter Stand.
    next.progressIndex = Math.max(0, fromIndex);
    next.lastArrivalMin = null;
    next.lastFromDistanceM = fromDistance ?? state.lastFromDistanceM;
    next.lastToDistanceM = toDistance ?? state.lastToDistanceM;
    next.atToSince = null;
    next.missedAt = null;
    next.sent = sent;
    return { state: next, events };
  }
  if (observation.manual === "alighted") {
    // „Ich bin ausgestiegen" heißt: die Etappe ist vorbei, egal was die
    // Echtzeit gerade sagt. Der Fahrende weiß es besser als der Fahrplan.
    next.phase = "riding";
  }

  // ------------------------------------------------------------- Fortschritt
  /*
    Nur waehrend der Fahrt fortschreiben. Vor dem Einstieg (und beim Warten
    auf den Umstieg) darf die Uhr den Stand nicht schon bis hinter den
    Einstiegshalt hochzaehlen — sonst steht nach dem Einsteigen ein spaeterer
    Halt als "aktuell" in der Kette.
  */
  if (state.phase === "riding" && !positionOnly && observation.stops.length > 0) {
    for (let index = 0; index < observation.stops.length; index += 1) {
      const actual = actualMinutes(observation.stops[index]);
      if (actual == null) continue;
      if (clockDelta(observation.clockMin, actual) >= 0) {
        next.progressIndex = Math.max(next.progressIndex, index);
      }
    }
  }

  // ---------------------------------------------------------- Einsteigen
  const boardingPhase = state.phase === "before-boarding" || state.phase === "waiting-transfer";
  if (boardingPhase) {
    const departure = actualMinutes(fromStop) ?? clockMinutes(leg.from.planned);
    const remaining = departure == null ? null : clockDelta(departure, observation.clockMin);
    const platform = observation.platform ?? fromStop?.platform ?? null;

    if (!positionOnly && leg.from.platform && platform && platform !== leg.from.platform) {
      emit("platform-change", "platform", {
        platform,
        planned: leg.from.platform,
        stop: leg.from.name,
        line: leg.line,
      });
    }

    if (!positionOnly && remaining != null && remaining > 1 && remaining <= plan.leadMinutes) {
      emit(state.phase === "waiting-transfer" ? "transfer-soon" : "board-soon", "lead", {
        line: leg.line,
        stop: leg.from.name,
        to: leg.to.name,
        platform,
        minutes: Math.max(1, Math.round(remaining)),
        time: actualClock(fromStop, leg.from.planned),
        walk: leg.walk ? 1 : null,
        // Fuer „Einstieg statt Umstieg", wenn die vorige Etappe ein Fussweg war.
        fromWalk: plan.legs[next.legIndex - 1]?.walk ? 1 : null,
      });
    }

    if (!positionOnly && remaining != null && remaining >= -1 && remaining <= 1) {
      emit("board-now", "now", {
        line: leg.line,
        stop: leg.from.name,
        to: leg.to.name,
        platform,
        time: actualClock(fromStop, leg.from.planned),
        walk: leg.walk ? 1 : null,
      });
    }

    const inside = fromDistance != null && fromDistance <= radius;
    const leftStop =
      wasAtFrom && fromDistance != null && fromDistance > radius * COMPANION.leaveFactor;
    const overdue =
      !positionOnly && remaining != null && remaining <= -COMPANION.boardGraceMin;
    /*
      „Verpasst" gilt nur fuer Fahrt-Etappen: ein Fussweg faehrt nicht ab, und
      die Meldung nennt die Linie (`companion.missed`). Wer beim Losgehen
      spaeter dran ist, geht einfach los.
    */
    const missed =
      !positionOnly &&
      !leg.walk &&
      remaining != null &&
      remaining <= -COMPANION.missedAfterMin &&
      inside;
    /*
      Nach „verpasst" darf das spaetere Weggehen nicht als Einstieg zaehlen —
      sonst steht kurz hintereinander „Fahrt verpasst?" und „eingestiegen".
      Gemerkt wird das in `missedAt`; eine neue, spaetere Abfahrt (die
      Verspaetung waechst) hebt den Merker wieder auf.
    */
    if (!positionOnly && remaining != null && remaining > -COMPANION.missedAfterMin) {
      next.missedAt = null;
    }
    const missedBefore = next.missedAt != null;

    if (!missedBefore && (leftStop || (overdue && !inside))) {
      emit("boarded", "auto", {
        line: leg.line,
        to: leg.to.name,
        time: toStop?.time ?? leg.to.planned ?? null,
        walk: leg.walk ? 1 : null,
      });
      next.phase = "riding";
      next.progressIndex = Math.max(0, fromIndex);
      next.lastArrivalMin = null;
      next.missedAt = null;
    } else if (missed) {
      emit("missed", "departed", {
        line: leg.line,
        stop: leg.from.name,
        time: actualClock(fromStop, leg.from.planned),
      });
      next.phase = "before-boarding";
      next.missedAt = observation.now;
    }

    // Verspätung auch vor dem Einstieg melden (Band wechselt).
    if (!positionOnly) {
      const delay = fromStop?.delayMin ?? null;
      if (delay != null && bandFor(delay) > bandFor(next.lastDelayMin)) {
        emit("delay", `band-${bandFor(delay)}`, {
          line: leg.line,
          stop: leg.from.name,
          delayMin: delay,
          time: actualClock(fromStop, leg.from.planned),
        });
        next.lastDelayMin = delay;
      }
    }

    next.lastFromDistanceM = fromDistance ?? state.lastFromDistanceM;
    next.lastToDistanceM = toDistance ?? state.lastToDistanceM;
    next.sent = sent;
  }

  // --------------------------------------------------------------- Fahren
  if (next.phase === "riding") {
    const target = toIndex >= 0 ? toIndex : observation.stops.length - 1;
    const arrival = actualMinutes(observation.stops[target]);
    const remainingStops = target - next.progressIndex;
    const arrivedByTime =
      !positionOnly && arrival != null && clockDelta(observation.clockMin, arrival) >= 0;
    const leftStop =
      wasAtTo && toDistance != null && toDistance > radius * COMPANION.leaveFactor;
    const manualAlight = !positionOnly && observation.manual === "alighted";
    /*
      Ankunft beim Erreichen, nicht erst beim Verlassen: Wer im Fangradius des
      Zielhalts stehen bleibt, ist dort angekommen — beim Aussteigen, am
      Umstieg und am Ziel. Bis 22.12. zaehlten nur die Uhr und das Weggehen;
      wer ankam und stehen blieb, sah „Bin angekommen" statt der Meldung.

      Ein einzelner Fix im Radius ist noch keine Ankunft: erst wer
      `arriveDwellMs` lang dort bleibt, gilt als da. Das Verlassen des Radius
      bleibt der zweite Weg fuer den Fall, dass der erste Fix im Radius schon
      der letzte war (Bestandsregel, ).
    */
    const insideTo = toDistance != null && toDistance <= radius;
    if (insideTo) next.atToSince = next.atToSince ?? observation.now;
    else if (toDistance != null) next.atToSince = null;
    const dwelled =
      insideTo &&
      next.atToSince != null &&
      observation.now - next.atToSince >= COMPANION.arriveDwellMs;

    if (arrivedByTime || leftStop || dwelled || manualAlight) {
      const isLast = leg.index >= plan.legs.length - 1;
      if (isLast) {
        /*
          GPS-first fuers Fahrtenbuch: Lag beim Abschluss eine Position vor und
          sind die Zielkoordinaten bekannt, muss die Ankunft durch die Naehe
          zum Zielhalt bestaetigt sein. `wasAtTo` deckt den Geofence-Weg ab,
          `toDistance` den Fall, dass die Zielzeit genau beim Eintreffen
          erreicht wird. Ohne Position oder ohne Koordinaten bleibt der
          Zeit-/manuelle Weg als Fallback (siehe `arrivalAllowsJourney`).
        */
        const gps = position != null ? 1 : 0;
        const coords = toCoords != null ? 1 : 0;
        const verified =
          gps === 1 &&
          coords === 1 &&
          (wasAtTo || (toDistance != null && toDistance <= radius))
            ? 1
            : 0;
        emit("arrived", "destination", {
          stop: leg.to.name,
          line: leg.line,
          time: actualClock(observation.stops[target], leg.to.planned),
          walk: leg.walk ? 1 : null,
          gps,
          coords,
          verified,
        });
        next.phase = "done";
      } else {
        /*
          Naechste Etappe. `isLast` oben garantiert, dass es sie gibt — hier
          wird sie einmal geholt, statt bei jedem Zugriff neu zu hoffen.
        */
        const following = plan.legs[leg.index + 1];
        if (!following) return { state: next, events };
        const arrivalAt = arrival ?? observation.clockMin;
        const nextDeparture =
          clockMinutes(following.from.planned) ?? null;
        const wait =
          nextDeparture == null ? null : clockDelta(nextDeparture, arrivalAt);
        emit("transfer", "arrive", {
          stop: leg.to.name,
          line: leg.line,
          nextLine: following.line,
          nextStop: following.to.name,
          nextTime: following.from.planned ?? null,
          nextPlatform: following.from.platform ?? null,
          waitMin: wait,
          walk: leg.walk ? 1 : null,
        });
        if (wait != null && wait < COMPANION.transferMinMin) {
          emit("transfer-risk", "tight", {
            nextLine: following.line,
            nextTime: following.from.planned ?? null,
            arrivalTime: observation.stops[target]?.time ?? leg.to.planned ?? null,
            waitMin: wait,
          });
        }
        next.phase = "waiting-transfer";
        next.legIndex = leg.index + 1;
        next.progressIndex = 0;
        next.lastDelayMin = null;
        next.lastArrivalMin = arrivalAt;
        /*
          Der Umstiegshalt ist zugleich der Einstiegshalt der naechsten Etappe.
          Die bisherige Entfernung dorthin (`toDistance`) als Ausgangswert
          uebernehmen: sonst geht das Wissen „wir waren im Fangbereich" beim
          Wechsel verloren und das Verlassen erkannte den Einstieg nicht.
        */
        next.lastFromDistanceM = toDistance;
        next.lastToDistanceM = null;
        // Die naechste Etappe hat ein anderes Ziel: Verweilzeit neu messen.
        next.atToSince = null;
        // „Verpasst" galt der vorigen Etappe.
        next.missedAt = null;
      }
      next.sent = sent;
      return { state: next, events };
    }

    if (
      !positionOnly &&
      !leg.walk &&
      target >= 0 &&
      remainingStops <= plan.alightStopsBefore &&
      remainingStops >= 0
    ) {
      emit("alight-soon", `stops-${remainingStops}`, {
        stop: leg.to.name,
        line: leg.line,
        stopsRemaining: remainingStops,
        time: actualClock(observation.stops[target], leg.to.planned),
        delayMin: observation.stops[target]?.delayMin ?? null,
      });
    }

    if (!positionOnly) {
      const delay = observation.stops[target]?.delayMin ?? null;
      if (delay != null && bandFor(delay) > bandFor(next.lastDelayMin)) {
        emit("delay", `band-${bandFor(delay)}`, {
          line: leg.line,
          stop: leg.to.name,
          delayMin: delay,
          time: actualClock(observation.stops[target], leg.to.planned),
        });
        next.lastDelayMin = delay;
      }
    }

    next.lastFromDistanceM = fromDistance ?? state.lastFromDistanceM;
    next.lastToDistanceM = toDistance ?? state.lastToDistanceM;
    next.sent = sent;
  }

  // ------------------------------------------------------- Anschlussrisiko
  if (!positionOnly && next.phase === "waiting-transfer") {
    const following = plan.legs[next.legIndex];
    if (!following) {
      next.phase = "done";
      next.sent = sent;
      return { state: next, events };
    }
    const nextDeparture = actualMinutes(observation.stops[fromIndex]) ?? clockMinutes(following.from.planned);
    if (nextDeparture != null) {
      const wait =
        next.lastArrivalMin == null ? null : clockDelta(nextDeparture, next.lastArrivalMin);
      if (wait != null && wait < COMPANION.transferMinMin) {
        emit("transfer-risk", "late", {
          nextLine: following.line,
          nextTime: following.from.planned ?? null,
          arrivalTime: null,
          waitMin: wait,
        });
      }
    }
  }

  // ---------------------------------------------------------------- Meldungen
  for (const notice of positionOnly ? [] : (observation.notices ?? [])) {
    const key = noticeKey(notice);
    if (sent[key] || plan.noticeKeys.includes(key)) continue;
    emit("notice", key, { title: notice.title, line: leg.line });
  }

  next.sent = sent;
  return { state: next, events };
}
