"use client";

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type {
  CompanionEventKind,
  CompanionLeg,
  CompanionPhase,
  CompanionStopRef,
  CompanionState,
} from "@/domain/companion";
import {
  clockDelta,
  clockMinutes,
  companionStopRadius,
  metersBetween,
  noticeKey,
  stopIndexOf,
} from "@/domain/companion";
import type { TripStop } from "@/domain/connection";
import type { Notice } from "@/domain/notice";
import type { MessageKey } from "@/i18n/messages";
import { ArrivalConfetti } from "./ArrivalConfetti";
import { JourneyDoneCard } from "@/components/journey/JourneyDoneCard";
import { useLocale, useT } from "@/i18n/provider";
import { shortStopName } from "@/lib/efaPlace";
import { companionText } from "@/lib/companionText";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/duration";
import { spokenDuration } from "@/components/ui/DurationText";
import { minutesUntil } from "@/lib/timeLabel";
import { DeltaText } from "@/components/ui/PunctualityNote";
import { Icon, type IconName } from "@/components/ui/Icon";
import { LineBadge } from "@/components/ui/LineBadge";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { EmptyTripCard } from "@/components/ui/EmptyTripCard";
import {
  PEARL_AXIS,
  PEARL_AXIS_STYLE,
  PEARL_NAME_MAIN,
  PEARL_NAME_SMALL,
  PEARL_NODE_BASE,
  PEARL_NODE_INTERCHANGE,
  PEARL_NODE_MAIN_FILLED,
  PEARL_NODE_MAIN_OPEN,
  PEARL_NODE_SMALL_FILLED,
  PEARL_NODE_SMALL_OPEN,
  PEARL_ROW,
  PEARL_TEXT_CENTER_MAIN,
  PEARL_TEXT_CENTER_SMALL,
  PEARL_TIME_MAIN,
  PEARL_TIME_SMALL,
  pearlNodeOffsetRem,
} from "@/components/ui/pearlChain";
import { motColor, motKindForLeg } from "@/components/ui/mot";
import type {
  CompanionController,
  CompanionLive,
  CompanionPosition,
} from "@/hooks/useCompanion";
import { parseCoords } from "@/lib/coords";

const PHASE_LABEL: Record<CompanionPhase, MessageKey> = {
  "before-boarding": "companion.phase.before-boarding",
  riding: "companion.phase.riding",
  "waiting-transfer": "companion.phase.waiting-transfer",
  done: "companion.phase.done",
  cancelled: "companion.phase.cancelled",
};

const ACTION_LABEL: Record<CompanionPhase, MessageKey> = {
  "before-boarding": "companion.nextBoard",
  riding: "companion.nextAlight",
  "waiting-transfer": "companion.nextTransfer",
  done: "companion.nextArrived",
  cancelled: "companion.nextCancelled",
};

type LegStatus = "done" | "active" | "next" | "planned" | "cancelled";

const IMPORTANT_EVENTS: ReadonlySet<CompanionEventKind> = new Set([
  "delay",
  "cancelled",
  "platform-change",
  "notice",
  "transfer-risk",
  "missed",
]);

/**
 * Fangradien (Geofence) sind ein verstecktes Extra: kein eigener Knopf, keine
 * Kennzeichnung. Der Standort-Knopf im Titel schaltet sie per langem Halten
 * oder Doppeltipp; ein normaler Tipp schaltet nur die Ortung. Standard: aus.
 */
const GEOFENCE_LONG_PRESS_MS = 550;
const GEOFENCE_DOUBLE_TAP_MS = 450;

/**
 * Mitte der Namenszeile in der Reiseuebersicht. Die Zeilen sind enger als in
 * der Perlenkette (`py-0.5` und `leading-tight` statt `py-1` mit
 * Standard-Zeilenhöhe), damit die Karte flach bleibt. Knoten und
 * Achsen-Stummel sitzen damit trotzdem auf der ersten Textzeile.
 */
const OVERVIEW_TEXT_CENTER_REM = 0.8;
const OVERVIEW_NODE_OFFSET_REM = OVERVIEW_TEXT_CENTER_REM - 0.5;

type RowStatus =
  "passed" | "current" | "next" | "destination" | "start" | "planned";

interface Row {
  id?: string;
  name: string;
  platform: string | null;
  planned: string | null;
  actual: string | null;
  delayMin: number | null;
  coords?: string;
  skipped?: boolean;
  status: RowStatus;
}

function addMinutes(
  clock: string | null,
  minutes: number | null,
): string | null {
  if (!clock || minutes == null) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (!match) return null;
  const total =
    (Number(match[1]) * 60 + Number(match[2]) + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Uhrzeit fuer die Reiseuebersicht: die effektive Zeit (Plan + Verspaetung),
 * wenn der Live-Verlauf dieser Etappe vorliegt. Sonst die Planzeit.
 */
function summaryClock(
  leg: CompanionLeg | undefined,
  stop: CompanionStopRef | undefined,
  live: CompanionLive | null,
  last: boolean,
): string | null {
  const planned = stop?.planned ?? null;
  if (!leg || !live || live.legIndex !== leg.index) return planned;
  const found = stop?.id
    ? live.run.stops.find((entry) => entry.id === stop.id)
    : undefined;
  const target =
    found ??
    (last ? live.run.stops[live.run.stops.length - 1] : live.run.stops[0]);
  return (
    addMinutes(target?.time ?? planned, target?.delayMin ?? null) ?? planned
  );
}

function planStop(stop: CompanionStopRef): Row {
  return {
    id: stop.id,
    name: stop.name,
    platform: stop.platform ?? null,
    planned: stop.planned ?? null,
    actual: null,
    delayMin: null,
    coords: stop.coords,
    skipped: stop.skipped,
    status: "planned",
  };
}

/**
 * Halt, an dem das Geraet laut Ortung gerade steht: naechster Halt im
 * Fangbereich (60 m, bei ungenauer Ortung groesser). Frueher lag der
 * Umkreis bei 500 m — dadurch sprang die Kette schon Hunderte Meter vor dem
 * Halt auf den naechsten und zeigte Standort und Folghalt zu frueh
 * (gemeldet 19.12.). Ausserhalb des Fangbereichs bleibt die Zeitrechnung
 * (Planzeit plus Verspaetung) ueber `state.progressIndex`.
 */
function gpsStopIndex(
  rows: Row[],
  position: CompanionPosition | null,
): number | null {
  if (!position) return null;
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  rows.forEach((row, index) => {
    const coords = parseCoords(row.coords);
    if (!coords) return;
    const distance = metersBetween(position, coords);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  const radius = companionStopRadius(position.accuracy);
  return best >= 0 && bestDistance <= radius ? best : null;
}

/**
 * Halte einer Etappe: live, sobald der Verlauf der aktiven Etappe da ist,
 * sonst aus dem Plan. Die Statuswerte (gefahren/aktuell/naechster/Ziel)
 * kommen aus dem Zustand — dieselbe Quelle wie die Meldungen.
 */
function rowsFor(
  leg: CompanionLeg,
  state: CompanionState,
  live: CompanionLive | null,
  position: CompanionPosition | null = null,
): Row[] {
  const isActive = leg.index === state.legIndex;
  let rows: Row[] = [];
  let offset = 0;

  if (
    isActive &&
    live &&
    live.legIndex === leg.index &&
    live.run.stops.length > 0
  ) {
    const from = stopIndexOf(live.run.stops, leg.from);
    const to = stopIndexOf(live.run.stops, leg.to, Math.max(0, from));
    if (from >= 0) {
      const slice = live.run.stops.slice(from, to >= 0 ? to + 1 : undefined);
      offset = from;
      rows = slice.map((stop: TripStop) => ({
        id: stop.id,
        name: stop.name,
        platform: stop.platform ?? null,
        planned: stop.time,
        actual: addMinutes(stop.time, stop.delayMin),
        delayMin: stop.delayMin,
        coords: stop.coords,
        skipped: stop.skipped,
        status: "planned",
      }));
    }
  }

  if (rows.length === 0) {
    const stops = leg.stops?.length ? leg.stops : [leg.from, leg.to];
    rows = stops.map(planStop);
  }

  const last = rows.length - 1;
  return rows.map((row, index) => {
    let status: RowStatus;
    if (isActive && state.phase === "riding") {
      const near = gpsStopIndex(rows, position);
      /*
        Im Fangbereich eines Halts bleibt dieser noch der naechste Halt: auf
        der Kette ruecken wir erst vor, wenn der Radius wieder verlassen ist
        (gemeldet 19.12.). Fuer das Endziel gilt die Sonderregel nicht, dort
        bleibt die Zielmarkierung wie bisher.
      */
      const current =
        near != null
          ? near < last
            ? Math.max(0, near - 1)
            : near
          : Math.max(0, Math.min(last, state.progressIndex - offset));
      if (current >= last) {
        status = index === last ? "destination" : "passed";
      } else if (index < current) {
        status = "passed";
      } else if (index === current) {
        status = "current";
      } else if (index === current + 1) {
        status = "next";
      } else {
        status = index === last ? "destination" : "planned";
      }
    } else if (leg.index < state.legIndex || state.phase === "done") {
      status = index === last ? "destination" : "passed";
    } else {
      status =
        index === 0 ? "start" : index === last ? "destination" : "planned";
    }
    return { ...row, status };
  });
}

function legStatus(leg: CompanionLeg, state: CompanionState): LegStatus {
  if (leg.index < state.legIndex || state.phase === "done") return "done";
  if (leg.index > state.legIndex) return "planned";
  if (state.phase === "cancelled") return "cancelled";
  return state.phase === "riding" ? "active" : "next";
}

type NodeRole =
  | "start"
  | "destination"
  | "interchange"
  | "next"
  | "passed"
  | "planned";

/*
  Der Start- und der Zielknoten einer Etappe sind strukturell, nicht vom
  Fortschritt abhaengig: Start bleibt ein offener Ring, das Etappenziel ein
  gefuellter Knoten (beim Umstieg mit Wechselsymbol). Vorher wurde das Ziel
  einer Zwischenetappe als kleiner grauer Punkt gezeichnet und ein Fussweg
  endete als „naechster Halt" — die Kette hatte damit keinen klaren Anfang
  und kein klares Ende. Die Farbe kommt jetzt von der Etappe selbst.
*/
function Node({
  role,
  color,
  testId,
}: {
  role: NodeRole;
  color: string;
  /**
   * Eigene Testid fuer Knoten ausserhalb der Perlenkette (Uebersicht). Ohne
   * sie hiessen die beiden Start-/Zielknoten der Uebersicht wie die der
   * Kette, und `getByTestId("companion-node-…")` fände sie doppelt.
   */
  testId?: string;
}) {
  /*
    Gefuellt = hinter uns bzw. Ziel/Umstieg, offen = vor uns bzw. Start.
    Nur Start und Ziel sind grosse Knoten (Etappengrenzen). Der Halt mit
    Status „current" steht in der Kette VOR dem Standort-Marker — er liegt
    also schon hinter uns und wird wie ein gefahrener Halt grau gefuellt
    dargestellt (gemeldet 20.12.).
  */
  const FILLED: ReadonlySet<NodeRole> = new Set(["destination", "interchange"]);
  const OUTLINED: ReadonlySet<NodeRole> = new Set(["start"]);
  const classes: Record<NodeRole, string> = {
    start: PEARL_NODE_MAIN_OPEN,
    destination: PEARL_NODE_MAIN_FILLED,
    interchange: PEARL_NODE_INTERCHANGE,
    next: PEARL_NODE_SMALL_OPEN,
    passed: PEARL_NODE_SMALL_FILLED,
    planned: PEARL_NODE_SMALL_OPEN,
  };
  return (
    <span
      aria-hidden
      data-testid={testId ?? `companion-node-${role}`}
      className={cn(PEARL_NODE_BASE, classes[role])}
      style={
        FILLED.has(role)
          ? { backgroundColor: color }
          : OUTLINED.has(role)
            ? { borderColor: color }
            : undefined
      }
    >
      {role === "interchange" ? (
        <Icon name="repeat" size={9} className="text-[var(--on-line)]" />
      ) : null}
    </span>
  );
}

function roleOfRow(status: RowStatus): NodeRole {
  if (status === "start") return "start";
  /*
    Der als „current" gefuehrte Halt steht vor dem Standort-Marker in der
    Kette, ist also bereits hinter der Position — darum dieselbe volle graue
    Kugel wie „passed".
  */
  if (status === "current") return "passed";
  if (status === "next") return "next";
  if (status === "destination") return "destination";
  if (status === "passed") return "passed";
  return "planned";
}

/**
 * Halt in der Status-Box: Icon links, Label oben, Haltestelle darunter.
 * Ausstieg/Einstieg, aktueller und naechster Halt nutzen dieselbe Zeile,
 * damit sie auf einer Ebene und im selben Design stehen.
 */
function StopBoxRow({
  icon,
  label,
  name,
  testId,
}: {
  icon: IconName;
  label: string | null;
  name: string;
  testId?: string;
}) {
  return (
    <p
      data-testid={testId}
      className="flex items-start gap-2 text-sm text-[var(--ink)]"
    >
      <Icon
        name={icon}
        size={16}
        className="mt-0.5 shrink-0 text-[var(--brand)]"
      />
      <span className="min-w-0">
        {label ? (
          <span className="block text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            {label}
          </span>
        ) : null}
        <span className="block font-semibold">{name}</span>
      </span>
    </p>
  );
}

/** Ein Halt in der Perlenkette — dieselbe Achse und Knoten wie im Detail. */
function StopLine({
  row,
  role,
  color,
  platformKey,
  top = false,
  bottom = false,
  t,
}: {
  row: Row;
  role: NodeRole;
  color: string;
  platformKey: MessageKey;
  top?: boolean;
  bottom?: boolean;
  t: ReturnType<typeof useT>;
}) {
  /*
    Fett und gross sind nur der erste Halt oben und das Etappenziel ganz
    unten — unabhaengig vom Fortschritt. Vorher wurde stattdessen der
    aktuelle Halt („hinter meiner Position") hervorgehoben, sobald der
    Start schon gefahren war (gemeldet 19.12.).
  */
  const mainRole = top || bottom;
  /*
    Knoten auf die erste Textzeile der Zeile zentrieren: grosse Hauptknoten
    (size-4) und kleine Zwischenknoten (size-3) haben unterschiedliche
    Radien, ebenso die Zeilen mit Haupttext (text-base) und kleinem Text
    (text-sm plus py-1). Ohne den Versatz sass jede Perle rund 4–8 px zu hoch
    neben ihrem Namen (gemeldet 20.12.).
  */
  const largeNode =
    role === "start" || role === "destination" || role === "interchange";
  const textCenterRem = mainRole ? PEARL_TEXT_CENTER_MAIN : PEARL_TEXT_CENTER_SMALL;
  const nodeOffsetRem = pearlNodeOffsetRem(mainRole, largeNode);
  return (
    <div data-testid={`companion-stop-${row.status}`} className={PEARL_ROW}>
      <div className="relative flex justify-center self-stretch">
        <span
          aria-hidden
          className={PEARL_AXIS}
          style={{
            ...PEARL_AXIS_STYLE,
            background: color,
            /*
              Die Achse endet an den beiden Etappengrenzen exakt in der
              Knotenmitte. Unten zaehlt der Abstand von der Oberkante, nicht
              `bottom`: bei umgebrochenem Namen oder Steig-Zeile ist die Zeile
              hoeher als der Knoten, der Stummel ragte sonst darunter hervor.
            */
            ...(top ? { top: `${textCenterRem}rem` } : {}),
            ...(bottom
              ? { top: "0", bottom: "auto", height: `${textCenterRem}rem` }
              : {}),
          }}
        />
        <span
          className="flex shrink-0"
          style={{ marginTop: `${nodeOffsetRem}rem` }}
        >
          <Node role={role} color={color} />
        </span>
      </div>
      <div className={cn("min-w-0", mainRole ? "pb-1" : undefined)}>
        <p className={mainRole ? PEARL_NAME_MAIN : PEARL_NAME_SMALL}>
          <span
            className={cn(
              row.skipped && "line-through decoration-[var(--delay)]",
            )}
          >
            {row.name}
          </span>
          {row.skipped ? (
            <span className="ml-1.5 rounded-full bg-[var(--delay-soft)] px-1.5 py-0.5 text-[0.625rem] font-bold uppercase text-[var(--delay)]">
              {t("detail.skipped")}
            </span>
          ) : null}
        </p>
      </div>
      <div
        className={cn(
          mainRole ? PEARL_TIME_MAIN : PEARL_TIME_SMALL,
          "whitespace-nowrap text-right",
        )}
      >
        <span className={cn(row.skipped && "line-through")}>
          {row.planned ?? row.actual ?? "–"}
        </span>
        {row.delayMin != null && row.delayMin !== 0 ? (
          <span className="ml-1">
            <DeltaText minutes={row.delayMin} muted={row.status === "passed"} />
          </span>
        ) : null}
        {row.platform && mainRole ? (
          <p className="text-xs text-[var(--ink-muted)]">
            {t(platformKey, { platform: row.platform })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Anteil der Fahrt, der hinter uns liegt — fuer den Balken in der Uebersicht. */
function journeyProgress(
  plan: NonNullable<CompanionController["plan"]>,
  state: CompanionState,
  live: CompanionLive | null,
  position: CompanionPosition | null = null,
): number {
  if (plan.legs.length === 0) return 0;
  if (state.phase === "done") return 1;
  const leg = plan.legs[state.legIndex];
  if (!leg) return 0;
  const rows = rowsFor(leg, state, live, position);
  const reached = rows.filter(
    (row) => row.status === "passed" || row.status === "current",
  ).length;
  const fraction = rows.length > 0 ? reached / rows.length : 0;
  return Math.min(1, (state.legIndex + fraction) / plan.legs.length);
}

/**
 * Eine Meldung der Fahrt: Titel, Zeile darunter und der EFA-Text.
 *
 * Der Text ist auf drei Zeilen gekuerzt und laesst sich aufklappen
 * (gemeldet 18.12.). Ob der Knopf noetig ist, entscheidet die Laenge des
 * Textes statt einer Messung: die Ansicht wird auch serverseitig gerendert,
 * dort gibt es kein Layout — ein fehlender Knopf waere schlimmer als einer
 * zu viel.
 */
function CompanionNotice({ notice }: { notice: Notice }) {
  const t = useT();
  const [offen, setOffen] = useState(false);
  const text = notice.html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const kuerzbar = text.length > 160;

  return (
    <li>
      <p className="text-xs font-semibold text-[var(--ink)]">{notice.title}</p>
      {notice.subtitle ? (
        <p className="text-xs text-[var(--ink-muted)]">{notice.subtitle}</p>
      ) : null}
      {/*
        Fremd-HTML von EFA — im Mapper bereinigt (`sanitizeEfaHtml`),
        gleiche Behandlung wie in den Meldungen und Abfahrten.
      */}
      <div
        className={cn(
          "mt-0.5 text-xs leading-relaxed text-[var(--ink-muted)] [&_a]:text-[var(--brand)] [&_li]:ml-4 [&_li]:list-disc [&_p]:mb-1",
          kuerzbar && !offen && "line-clamp-3",
        )}
        /*
          Gekuerzt: `line-clamp` schneidet nur visuell — der volle Text bliebe
          im Accessibility-Tree, und „Mehr anzeigen" bewirkte für Screenreader
          nichts. `inert`/`aria-hidden` machen das Zuklappen echt.
        */
        inert={kuerzbar && !offen ? true : undefined}
        aria-hidden={(kuerzbar && !offen) || undefined}
        dangerouslySetInnerHTML={{ __html: notice.html }}
      />
      {kuerzbar ? (
        <button
          type="button"
          aria-expanded={offen}
          onClick={() => setOffen((wert) => !wert)}
          className="mt-1 inline-flex min-h-6 items-center gap-1 text-xs font-semibold text-[var(--brand-strong)] hover:underline"
        >
          {offen ? t("notice.less") : t("notice.more")}
          <Icon name={offen ? "chevron-up" : "chevron-down"} size={14} />
        </button>
      ) : null}
    </li>
  );
}

/** Fuer welche Fahrt das Konfetti schon lief (pro Seitenaufruf einmal). */
const confettiGezeigt = new Set<string>();

export function CompanionView({
  controller,
  onClose,
  onReplan,
  onShowMap,
  onShowCompass,
  compassOpen = false,
  onSelectLeg,
  locationOn = true,
  onLocationToggle,
  onGeofenceToggle,
}: {
  controller: CompanionController;
  onClose: () => void;
  onReplan?: () => void;
  /** Karte auf einen Halt schicken („Auf der Karte zeigen"). */
  onShowMap?: (coords: string | null) => void;
  /** Kompass über der Karte ein-/ausblenden (neben dem Karten-Knopf). */
  onShowCompass?: () => void;
  /** Kompass gerade offen? — nur für den gedrückten Zustand des Knopfes. */
  compassOpen?: boolean;
  /** Gewaehlte Etappe melden — die Karte zoomt dann auf genau diese. */
  onSelectLeg?: (index: number) => void;
  /** GPS-Ortung und Kartenfolgen an? (Normaler Tipp auf den Standort-Knopf.) */
  locationOn?: boolean;
  /** Ortung ein-/ausschalten (normaler Tipp im Titel neben Aktualisieren). */
  onLocationToggle?: () => void;
  /**
   * Fangradien ein-/ausblenden — versteckt: nur per langem Halten (550 ms)
   * oder Doppeltipp auf den Standort-Knopf. Standard ist aus.
   */
  onGeofenceToggle?: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const {
    plan,
    state,
    lastEvent,
    live,
    position,
    error,
    updatedAt,
    isFetching,
    refresh,
  } = controller;
  const [selected, setSelected] = useState(state?.legIndex ?? 0);
  /**
   * Meldungsblock weggeklickt — gilt nur fuer diese geoeffnete Ansicht.
   * Beim naechsten Oeffnen (Komponente wird neu eingehängt) ist er wieder da.
   */
  const [noticesHidden, setNoticesHidden] = useState(false);
  useEffect(() => {
    setNoticesHidden(false);
  }, [plan?.id]);

  /*
    Versteckter Zugang zu den Fangradien: langes Halten (550 ms) oder zwei
    Tipps kurz hintereinander auf den Standort-Knopf. Beim Doppeltipp wird der
    erste Tipp zurueckgenommen — die Ortung bleibt, wie sie war, und nur die
    Ringe schalten. Gezaehlt statt `onDoubleClick`, damit es auch per Tastatur
    geht (zweimal Enter/Leertaste).
  */
  const geofenceHoldRef = useRef(0);
  const geofenceLongFiredRef = useRef(false);
  const geofenceTapRef = useRef(0);

  const stopGeofenceHold = () => window.clearTimeout(geofenceHoldRef.current);

  const onLocationPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    // Ein neuer Druck raeumt eine liegengebliebene Sperre weg.
    geofenceLongFiredRef.current = false;
    stopGeofenceHold();
    geofenceHoldRef.current = window.setTimeout(() => {
      geofenceLongFiredRef.current = true;
      onGeofenceToggle?.();
    }, GEOFENCE_LONG_PRESS_MS);
  };

  const onLocationClick = () => {
    /*
      Nach langem Halten folgt meist noch ein Klick beim Loslassen — der gehoert
      dem Longpress, nicht der Ortung.
    */
    if (geofenceLongFiredRef.current) {
      geofenceLongFiredRef.current = false;
      return;
    }
    const now = performance.now();
    if (now - geofenceTapRef.current < GEOFENCE_DOUBLE_TAP_MS) {
      geofenceTapRef.current = 0;
      // Ersten Tipp zuruecknehmen: Ortung soll sich nicht aendern.
      onLocationToggle?.();
      onGeofenceToggle?.();
      return;
    }
    geofenceTapRef.current = now;
    onLocationToggle?.();
  };

  /** Richtung des letzten Etappenwechsels — steuert die Einblendung. */
  const [slideDir, setSlideDir] = useState<"left" | "right" | null>(null);
  /*
    Ziel erreicht (letzte Etappe, Phase „done"): einmal ein kleines Konfetti.
    `confettiGezeigt` haelt es je Fahrt fest — wer die Ansicht danach erneut
    oeffnet, soll nicht wieder einen Regen bekommen. Die Menge lebt im Modul,
    nicht im Speicher: nach einem Neuladen darf es einmal wieder regnen.
  */
  const [confetti, setConfetti] = useState(false);
  const legSectionRef = useRef<HTMLElement | null>(null);
  /*
    Sekundentakt nur fuer den Alterungszaehler im Kopf („vor 12 s"). Der Wert
    kommt aus der letzten Auswertung, nicht aus einer eigenen Uhrzeit — die
    Ansicht behauptet also nichts ueber Daten, die sie nicht hat.
  */
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (state?.phase !== "done" || !plan) return;
    if (confettiGezeigt.has(plan.id)) return;
    confettiGezeigt.add(plan.id);
    setConfetti(true);
    // Nach dem Regen ist die Ebene wieder weg (die Stuecke blenden selbst aus;
    // Fallzeit bis 3,6 s plus Startverzoegerung).
    const timer = window.setTimeout(() => setConfetti(false), 4600);
    return () => window.clearTimeout(timer);
  }, [state?.phase, plan]);

  const activeLegIndex = state?.legIndex ?? null;
  useEffect(() => {
    if (activeLegIndex != null) setSelected(activeLegIndex);
  }, [activeLegIndex]);

  const go = (index: number) => {
    if (!plan) return;
    const next = Math.max(0, Math.min(plan.legs.length - 1, index));
    if (next === selected) return;
    // Naechster Abschnitt kommt von rechts, voriger von links — wie die Geste.
    setSlideDir(next > selected ? "right" : "left");
    setSelected(next);
    onSelectLeg?.(next);
    const scroll = () =>
      legSectionRef.current?.scrollIntoView?.({
        block: "start",
        behavior: "smooth",
      });
    if (typeof requestAnimationFrame === "function")
      requestAnimationFrame(scroll);
    else scroll();
  };

  /*
    Zusaetzlich zu den Pfeilen: horizontal ueber den Reiseverlauf wischen
    blaettert zum naechsten/vorigen Abschnitt. Nur Touch, damit Mausklicks
    und vertikales Scrollen unberuehrt bleiben; die Schwelle ist deutlich
    groesser als ein Tipp.
  */
  const swipeRef = useRef<{ x: number; y: number; pointerId: number } | null>(
    null,
  );
  const onTimelinePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType !== "touch") return;
    swipeRef.current = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
    };
  };
  const onTimelinePointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    go(selected + (dx < 0 ? 1 : -1));
  };
  const onTimelinePointerCancel = () => {
    swipeRef.current = null;
  };

  // ------------------------------------------------------------- leerer Zustand
  if (!plan || !state) {
    return (
      <Sheet
        role="dialog"
        ariaLabel={t("companion.title")}
        onClose={onClose}
        className="h-full"
      >
        <SheetHeader bordered={false} className="px-4 pt-3 pb-2.5">
          <div className="min-w-0 outline-none" tabIndex={-1} data-dialog-focus>
            <h1 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--ink)]">
              {t("companion.title")}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("companion.close")}
            className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </SheetHeader>
        <SheetBody className="px-4 py-6">
          <EmptyTripCard onPlan={onClose} />
        </SheetBody>
      </Sheet>
    );
  }

  const ageSeconds = updatedAt
    ? Math.max(0, Math.round((clock - updatedAt) / 1000))
    : null;

  const activeLeg = plan.legs[state.legIndex] ?? null;
  const activeRows = activeLeg ? rowsFor(activeLeg, state, live, position) : [];
  const boardingPhase =
    state.phase === "before-boarding" || state.phase === "waiting-transfer";
  /*
    Zwei Bezugspunkte:
      - Uhrzeit/Countdown und die grosse Haltestellen-Zeile zeigen unterwegs
        den AUSSTIEG am Abschnittsende („Ausstieg"/„Einstieg") — also wo man
        tatsaechlich ein- oder aussteigen muss.
      - Zusaetzlich bleibt der naechste Halt sichtbar, wie er vorher allein in
        der Box stand. Der aktuelle Halt steht weiter in der Perlenkette.
  */
  const focusRow = boardingPhase
    ? (activeRows[0] ?? null)
    : (activeRows[activeRows.length - 1] ?? activeRows[0] ?? null);
  const stopRow = focusRow;
  const nextRow =
    activeRows.find((row) => row.status === "next") ??
    activeRows.find((row) => row.status === "destination") ??
    activeRows[0] ??
    null;
  const walk = Boolean(activeLeg?.walk);
  /*
    Ein Fußweg wird EINMAL angesagt: „Fußweg 14 Minuten nach …". Vorher
    standen Badge („Fußweg 14 Minuten") und Titel („Fußweg nach …") getrennt
    nebeneinander, und Screenreader hörten das Wort zweimal.
  */
  const walkPhrase = (toName: string, minutes: number | null): string => {
    const stop = shortStopName(toName);
    if (minutes == null) return t("companion.walkTo", { stop });
    return minutes === 1
      ? t("companion.walkToMinutesOne", { stop })
      : t("companion.walkToMinutes", {
          minutes: t("duration.minutesMany", { minutes }),
          stop,
        });
  };
  const nextStop =
    state.phase === "riding" &&
    !walk &&
    nextRow &&
    nextRow.status === "next" &&
    nextRow !== focusRow
      ? nextRow
      : null;
  const isLastLeg = Boolean(
    activeLeg && activeLeg.index >= plan.legs.length - 1,
  );
  const stopLabel =
    walk || state.phase === "done" || state.phase === "cancelled"
      ? null
      : boardingPhase
        ? t("companion.boardStop")
        : t("companion.nextAlight");
  const target = focusRow?.actual ?? focusRow?.planned ?? null;
  const planned = focusRow?.planned ?? null;
  const remaining = minutesUntil(target);
  /*
    Countdown sichtbar und gesprochen getrennt: ab einer Stunde steht
    "in 1:41 h", was Screenreader als Uhrzeit lesen. Kurze Werte ("in 5 min",
    "jetzt") sind schon gesprochen lesbar.
  */
  const remainingLabel =
    remaining == null
      ? null
      : remaining <= 0
        ? t("departures.now")
        : remaining < 60
          ? t("departures.inMinutes", { min: remaining })
          : t("departures.inDuration", { duration: formatDuration(remaining) });
  const remainingLabelSpoken =
    remaining == null
      ? null
      : remaining <= 0
        ? t("departures.now")
        : remaining < 60
          ? t("departures.inMinutes", { min: remaining })
          : t("departures.inDuration", { duration: spokenDuration(t, remaining) });
  const important =
    lastEvent && IMPORTANT_EVENTS.has(lastEvent.kind)
      ? companionText(lastEvent, locale)
      : null;
  /*
    Nach einem Fussweg ist der naechste Schritt der EINSTIEG, kein Umstieg:
    die Karte und die Push-Texte sollen dasselbe sagen.
  */
  const afterWalk =
    state.phase === "waiting-transfer" &&
    state.legIndex > 0 &&
    Boolean(plan.legs[state.legIndex - 1]?.walk);
  const phaseLabel = walk
    ? t(
        state.phase === "riding"
          ? "companion.phase.walking"
          : "companion.phase.before-walk",
      )
    : afterWalk
      ? t("companion.phase.before-boarding")
      : t(PHASE_LABEL[state.phase]);
  /*
    Beim Fussweg steht die Handlung schon im Titel („Fußweg nach …") und in
    der Zeitzeile („Losgehen"). Eine dritte Wiederholung in der Pille waere
    redundant (gemeldet 18.12.).
  */
  const actionLabel = walk
    ? state.phase === "riding"
      ? t("companion.nextArrived")
      : ""
    : afterWalk
      ? t("companion.nextBoard")
      : t(ACTION_LABEL[state.phase]);
  const showBoarded =
    state.phase === "before-boarding" || state.phase === "waiting-transfer";
  const showAlighted = state.phase === "riding";

  const kind = activeLeg ? motKindForLeg(activeLeg) : "bus";
  const activeFromMin = clockMinutes(activeLeg?.from.planned);
  const activeToMin = clockMinutes(activeLeg?.to.planned);
  const activeDuration =
    activeFromMin != null && activeToMin != null
      ? clockDelta(activeToMin, activeFromMin)
      : null;
  const platformKey: MessageKey =
    kind === "train" ? "detail.platform" : "detail.platformBus";
  const platform =
    live?.platform ?? focusRow?.platform ?? activeLeg?.from.platform ?? null;

  const first = plan.legs[0];
  const last = plan.legs[plan.legs.length - 1];
  const summaryStart =
    summaryClock(first, first?.from, live, false) ??
    first?.from.planned ??
    null;
  const summaryEnd =
    summaryClock(last, last?.to, live, true) ?? last?.to.planned ?? null;
  const firstMin = clockMinutes(summaryStart);
  const lastMin = clockMinutes(summaryEnd);
  const durationMinutes =
    firstMin != null && lastMin != null ? clockDelta(lastMin, firstMin) : null;
  const duration =
    durationMinutes != null ? formatDuration(durationMinutes) : null;
  const transfers = Math.max(0, plan.legs.length - 1);
  const progress = journeyProgress(plan, state, live, position);
  /*
    Anzahl der Halte bis zum Abschnittsende — inklusive Ziel, aber ohne den
    aktuellen Halt. Am Ziel ist es 0, dann entfaellt die Zeile. Vorher zaehlte
    sie die Statuswerte; seit die grosse Karte den Ausstieg zeigt, muss die
    Zahl von hier bis zum Ziel herunterzaehlen („Ancora 4 fermate").
  */
  const activeCurrent = activeRows.findIndex((row) => row.status === "current");
  const stopsLeft =
    state.phase === "riding"
      ? activeCurrent >= 0
        ? activeRows.length - 1 - activeCurrent
        : 0
      : Math.max(0, activeRows.length - 1);

  const delay = focusRow?.delayMin ?? null;
  const statusPill = walk
    ? { label: t("companion.walk"), tone: "muted" as const }
    : state.phase === "cancelled"
      ? { label: t("companion.phase.cancelled"), tone: "delay" as const }
      : state.phase === "done"
        ? { label: t("companion.phase.done"), tone: "brand" as const }
        : delay == null
          ? { label: t("companion.noRealtime"), tone: "muted" as const }
          : delay === 0
            ? { label: t("companion.onTime"), tone: "brand" as const }
            : {
                label: `${delay > 0 ? "+" : ""}${delay} Min`,
                tone: "delay" as const,
              };

  /*
    Meldungen der Fahrt: EFA haengt sie an die Etappen (Bauarbeiten,
    Umleitung, Fussballspiel). Sie stehen in den Verbindungsdetails, im
    Begleiter bisher nirgends (gemeldet 18.12.). Gesammelt und einmal je
    Meldung — dieselbe Meldung kann an mehreren Etappen haengen.
  */
  const notices = (() => {
    const gesehen = new Set<string>();
    const liste: Notice[] = [];
    for (const leg of plan.legs) {
      for (const notice of leg.notices ?? []) {
        const key = noticeKey(notice);
        if (gesehen.has(key)) continue;
        gesehen.add(key);
        liste.push(notice);
      }
    }
    return liste;
  })();

  const mapCoords =
    stopRow?.coords ?? activeLeg?.from.coords ?? activeLeg?.to.coords ?? null;

  const selectedLeg = plan.legs[selected];
  const selectedRows = selectedLeg ? rowsFor(selectedLeg, state, live, position) : [];
  const selectedKind = selectedLeg ? motKindForLeg(selectedLeg) : "bus";
  const selectedColor = motColor(selectedKind);
  const selectedPlatformKey: MessageKey =
    selectedKind === "train" ? "detail.platform" : "detail.platformBus";
  const selectedStatus = selectedLeg
    ? legStatus(selectedLeg, state)
    : "planned";
  const selectedFirst = selectedRows[0];
  const selectedLast = selectedRows[selectedRows.length - 1];
  const selectedIsLast = selected === plan.legs.length - 1;
  /*
    Anfang und Ende jeder Etappe bleiben immer erkennbar: der Start als
    offener Ring mit heller Mitte, das Ziel als gefuellter Knoten (Umstieg
    mit Wechselsymbol) — wie in den Verbindungsdetails. Der Fortschritt
    aendert nur die Zwischenhalte, nie diese beiden Knoten (gemeldet 19.12.).
  */
  const selectedStartRole: NodeRole =
    selectedFirst?.status === "passed" || selectedFirst?.status === "current"
      ? "passed"
      : "start";
  const selectedEndRole: NodeRole = selectedIsLast
    ? "destination"
    : "interchange";
  const selectedFromMin = clockMinutes(selectedLeg?.from.planned);
  const selectedToMin = clockMinutes(selectedLeg?.to.planned);
  const selectedDuration =
    selectedFromMin != null && selectedToMin != null
      ? clockDelta(selectedToMin, selectedFromMin)
      : null;
  const nextLeg = plan.legs[selected + 1];
  const nextFromMin = clockMinutes(nextLeg?.from.planned);
  const waitNext =
    nextFromMin != null && selectedToMin != null
      ? clockDelta(nextFromMin, selectedToMin)
      : null;
  const currentIndex = selectedRows.findIndex(
    (row) => row.status === "current",
  );
  const showVehicle =
    selectedLeg != null &&
    selectedLeg.index === state.legIndex &&
    state.phase === "riding" &&
    currentIndex >= 0 &&
    currentIndex < selectedRows.length - 1;
  const vehicleRow = showVehicle ? (
    <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
      <div className="relative flex justify-center self-stretch py-1">
        <span
          aria-hidden
          className={PEARL_AXIS}
          style={{ ...PEARL_AXIS_STYLE, background: selectedColor }}
        />
        {/* Eigener Standort: derselbe pulsierende Punkt wie auf der Karte. */}
        <span className="relative z-10 grid size-4 place-items-center">
          <span className="user-dot scale-75">
            <span className="user-dot__pulse" aria-hidden="true" />
            <span className="user-dot__core" aria-hidden="true" />
          </span>
        </span>
      </div>
      <div className="py-1 text-xs font-semibold text-[var(--brand-strong)]">
        {t("companion.vehicleHere")}
      </div>
    </div>
  ) : null;

  return (
    <Sheet
      role="dialog"
      ariaLabel={t("companion.title")}
      onClose={onClose}
      className="relative h-full"
    >
      {confetti ? <ArrivalConfetti /> : null}
      <SheetHeader bordered={false} className="px-4 pt-2 pb-2">
        <div
          className="min-w-0 flex-1 outline-none"
          tabIndex={-1}
          data-dialog-focus
        >
          <h1 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--ink)]">
            {t("companion.title")}
          </h1>
          <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
            {phaseLabel}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {/*
            Standort-Knopf: normaler Tipp schaltet die Ortung (GPS + Karten-
            folgen). Die Fangradien — ein verstecktes Extra — haengen am langen
            Halten (550 ms) oder am Doppeltipp; standardmaessig sind sie aus.
          */}
          {onLocationToggle || onGeofenceToggle ? (
            <button
              type="button"
              data-testid="companion-location-toggle"
              onClick={onLocationClick}
              onPointerDown={onLocationPointerDown}
              onPointerUp={stopGeofenceHold}
              onPointerLeave={stopGeofenceHold}
              onPointerCancel={stopGeofenceHold}
              // Langer Druck soll kein Kontextmenue oeffnen (sonst bricht er ab).
              onContextMenu={(event) => event.preventDefault()}
              aria-label={t(
                locationOn ? "companion.locationHide" : "companion.locationShow",
              )}
              aria-pressed={locationOn}
              title={t(
                locationOn ? "companion.locationHide" : "companion.locationShow",
              )}
              className={cn(
                "grid size-9 shrink-0 touch-manipulation select-none place-items-center rounded-full [-webkit-touch-callout:none] hover:bg-[var(--brand-soft)]",
                locationOn
                  ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "text-[var(--ink-muted)]",
              )}
            >
              <Icon name="locate-fixed" size={16} className="shrink-0" />
            </button>
          ) : null}
          {/*
            Automatische Aktualisierung: derselbe Dreh-Knopf wie im
            Abfahrtsfenster, hier mit dem Alter der letzten Auswertung. Ein
            Tipp holt sofort neu, ohne auf den 25-Sekunden-Takt zu warten.
          */}
          <button
            type="button"
            onClick={refresh}
            aria-label={t("companion.refreshAria")}
            title={t("companion.refreshAria")}
            className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--brand)] hover:bg-[var(--brand-soft)]"
          >
            <Icon name="repeat" size={16} className="shrink-0" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("companion.close")}
            className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      </SheetHeader>

      <SheetBody className="space-y-2 px-4 pb-4">
        {/* ------------------------------------------------------- Uebersicht */}
        <section
          data-testid="companion-overview"
          className="rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)] px-4 py-2"
        >
          {/*
            Aufbau wie ein „zuletzt gesucht"-Chip (RouteChip): Schiene links
            (offener Ring, Faden, gefuellter Punkt), daneben Start klein und
            gedämpft ueber dem Ziel, die Zeiten rechts an ihrer Zeile.
            Fortschritt, Dauer und Umstiege stehen UNTEN ueber die ganze
            Kartenbreite (Wunsch 21.12.) — zwischen Start und Ziel engten sie
            die Schiene ein. Volle Haltestellennamen wie in der Perlenkette —
            die Uebersicht ist die Zusammenfassung der Reise, nicht die enge
            Kopfzeile (18.12.).
          */}
          <div className="grid grid-cols-[18px_minmax(0,1fr)_auto] gap-x-3">
            {/* Start */}
            <div className="relative flex justify-center self-stretch">
              <span
                aria-hidden
                className={cn(PEARL_AXIS, "bg-[var(--line)]")}
                style={{ ...PEARL_AXIS_STYLE, top: `${OVERVIEW_TEXT_CENTER_REM}rem` }}
              />
              <span
                className="flex shrink-0"
                style={{ marginTop: `${OVERVIEW_NODE_OFFSET_REM}rem` }}
              >
                <Node role="start" color="var(--brand)" testId="companion-overview-start" />
              </span>
            </div>
            <p className="min-w-0 break-words py-1 text-sm leading-tight text-[var(--ink-muted)]">
              {plan.origin.name}
            </p>
            <p className="whitespace-nowrap py-1 text-right text-xs font-semibold leading-tight tabular text-[var(--ink)]">
              <span className="sr-only">{t("companion.departure")} </span>
              <span>{summaryStart ?? "–"}</span>
            </p>

            {/* Ziel */}
            <div className="relative flex justify-center self-stretch">
              <span
                aria-hidden
                className={cn(PEARL_AXIS, "bg-[var(--line)]")}
                style={{
                  ...PEARL_AXIS_STYLE,
                  top: 0,
                  bottom: "auto",
                  height: `${OVERVIEW_TEXT_CENTER_REM}rem`,
                }}
              />
              <span
                className="flex shrink-0"
                style={{ marginTop: `${OVERVIEW_NODE_OFFSET_REM}rem` }}
              >
                <Node
                  role="destination"
                  color="var(--brand)"
                  testId="companion-overview-destination"
                />
              </span>
            </div>
            {/*
              Bewusst ausgeschrieben statt `PEARL_NAME_SMALL` plus Overrides:
              `cn` fuegt Klassen nur zusammen, es ueberschreibt keine Farbe —
              dann wuerde die gedaempfte Farbe der Kette gewinnen.
            */}
            <p className="min-w-0 break-words py-1 text-sm font-semibold leading-tight text-[var(--ink)]">
              {plan.destination.name}
            </p>
            <p className="whitespace-nowrap py-1 text-right text-xs font-semibold leading-tight tabular text-[var(--ink)]">
              <span className="sr-only">{t("companion.arrival")} </span>
              <span>{summaryEnd ?? "–"}</span>
            </p>
          </div>

          {/* Unten, volle Kartenbreite: Leiste, Dauer und Umstiege in EINER Zeile. */}
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <span
              aria-hidden
              className="h-1 min-w-10 flex-1 overflow-hidden rounded-full bg-[var(--line)]"
            >
              <span
                className="block h-full rounded-full bg-[var(--brand)]"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </span>
            <p className="shrink-0 text-xs text-[var(--ink-muted)]">
              {[
                duration,
                transfers === 0
                  ? t("results.direct")
                  : t(
                      transfers === 1
                        ? "results.interchangeOne"
                        : "results.interchangeMany",
                      { count: transfers },
                    ),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </section>

        {/* ------------------------------------------------- Naechster Schritt */}
        {activeLeg ? (
          <section
            data-testid="companion-status"
            className="relative overflow-hidden rounded-[var(--radius-sheet)] border-2 border-[var(--brand)] bg-[var(--brand-soft)] p-3"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-[var(--brand)] opacity-10 blur-2xl"
            />
            <div className="relative">
              {/*
                Beide Pillen teilen sich EINE Zeile: Schritt links, Echtzeit
                rechts (gemeldet 18.12.). Damit das auf dem Telefon passt,
                steht in der Schritt-Pille nur die Handlung („Einstieg");
                „Naechster Schritt ·" davor kommt erst, wenn die Karte breit
                genug ist.

                Reicht der Platz nicht (lange Handlung, grosse Schrift), bricht
                die Zeile — `wrap-reverse` legt die Status-Pille dann NACH
                OBEN und den naechsten Schritt darunter (Wunsch 21.12.).
                Vorher rutschte die Status-Pille an den rechten Rand der
                zweiten Zeile, direkt unter den Schritt, und klebte dort.
              */}
              <div className="flex flex-wrap-reverse items-center gap-x-2 gap-y-1.5">
                {/*
                  Am Ziel und bei Ausfall gibt es keinen naechsten Schritt —
                  dann steht hier nur die Status-Pille. Sonst sagten beide
                  Pillen dasselbe („Angekommen / Angekommen").
                */}
                {state.phase === "done" ||
                state.phase === "cancelled" ? null : (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--brand)] bg-[var(--surface)] px-2.5 py-1 text-[0.625rem] font-bold uppercase tracking-wide text-[var(--brand-strong)]">
                    <span className="size-1.5 shrink-0 rounded-full bg-[var(--brand)] motion-safe:animate-pulse" />
                    {/*
                      Kurz statt „Naechster Schritt ·": „Naechste: Ausstieg".
                      Damit passen beide Pillen auch auf dem Telefon in eine
                      Zeile (gemeldet 18.12.).
                    */}
                    {actionLabel
                      ? `${t("companion.nextShort")}: ${actionLabel}`
                      : t("companion.nextAction")}
                  </span>
                )}
                <span
                  /*
                    Beim Fußweg wiederholt die Pille nur das Wort aus dem Titel
                    („Fußweg" + „Fußweg nach …") — für Screenreader einmal
                    genug. Farbe und Punkt sind ohnehin dekorativ.
                  */
                  aria-hidden={walk || undefined}
                  className={cn(
                    "ml-auto inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold",
                    statusPill.tone === "delay"
                      ? "border-[var(--delay)] bg-[var(--delay-soft)] text-[var(--delay)]"
                      : statusPill.tone === "brand"
                        ? "border-[var(--brand)] bg-[var(--surface)] text-[var(--brand-strong)]"
                        : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)]",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "size-1.5 rounded-full",
                      statusPill.tone === "brand"
                        ? "bg-[var(--brand)]"
                        : statusPill.tone === "delay"
                          ? "bg-[var(--delay)]"
                          : "bg-[var(--ink-muted)]",
                    )}
                  />
                  {statusPill.label}
                </span>
              </div>

              <div className="mt-2 flex items-center gap-2.5">
                {/* Am Ziel keine Linie mehr: dort steht nur der Ankunftssatz. */}
                {state.phase === "done" ? null : (
                  <LineBadge
                    line={activeLeg.line}
                    product={activeLeg.product}
                    mot={activeLeg.mot}
                    modeType={activeLeg.modeType}
                    code={activeLeg.code}
                    symbol={activeLeg.symbol}
                    durationMin={activeDuration ?? undefined}
                    icon
                    // Den Fußweg sagt der Titel vollständig an (siehe unten).
                    spoken="none"
                  />
                )}
                <div className="min-w-0 flex-1">
                  {/*
                    Nur Fusswege duerfen umbrechen (Wunsch 21.12.): der
                    Haltestellenname ist die eigentliche Information und stand
                    bisher abgeschnitten („Fußweg nach Trudner B…"). Linien-
                    und Richtungstexte bleiben einzeilig mit Ellipse, damit
                    das Etappenbadge nicht wandert.
                  */}
                  <p
                    aria-hidden={walk && state.phase !== "done" ? true : undefined}
                    className={cn(
                      "text-base font-semibold text-[var(--ink)]",
                      walk && state.phase !== "done" ? "break-words" : "truncate",
                    )}
                  >
                    {/*
                      Am Ziel steht der Ankunftssatz hier, wo sonst die
                      Richtung (bzw. der Fussweg) steht — nicht unten im
                      Block (gemeldet 18.12.).
                    */}
                    {state.phase === "done"
                      ? t("companion.arrivedCard")
                      : walk
                        ? t("companion.walkTo", {
                            stop: shortStopName(activeLeg.to.name),
                          })
                        : activeLeg.direction || "–"}
                  </p>
                  {/*
                    Der Fußweg wird EINMAL vollständig angesagt („Fußweg
                    14 Minuten nach …") — nicht zusätzlich vom Badge davor.
                  */}
                  {walk && state.phase !== "done" ? (
                    <span className="sr-only">
                      {walkPhrase(activeLeg.to.name, activeDuration)}
                    </span>
                  ) : null}
                </div>
                {/*
                  Gleis/Steig gehoert zur Linie, nicht in die Kopfzeile:
                  dort standen sonst drei Elemente und die Schritt-Pille
                  brach um (gemeldet 18.12.).
                */}
                {/* Am Ziel ist der Steig egal — der Ankunftssatz braucht den Platz. */}
                {platform && state.phase !== "done" ? (
                  <span className="shrink-0 text-[0.6875rem] font-semibold text-[var(--brand-strong)]">
                    {t(platformKey, { platform })}
                  </span>
                ) : null}
              </div>

              <div className="mt-2 border-b border-[var(--line)] pb-2">
                <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  {boardingPhase
                    ? walk
                      ? t("companion.startWalk")
                      : t("companion.departure")
                    : t("companion.arrival")}
                </p>
                {/*
                  Grosse Uhrzeit und Countdown-Pille auf EINER Mittellinie;
                  Planzeit und Aktualitaet darunter (gemeldet 18.12.).
                */}
                <div className="mt-1 flex items-center justify-between gap-3">
                  <p className="min-w-0 text-4xl font-bold leading-none tracking-tight tabular text-[var(--ink)]">
                    {target ?? "–"}
                  </p>
                  {remaining != null ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--brand)] px-2.5 py-1 text-xs font-bold tabular text-[var(--on-line)]">
                      <Icon name="clock" size={12} />
                      <span aria-hidden="true">{remainingLabel}</span>
                      <span className="sr-only">{remainingLabelSpoken}</span>
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    {planned && planned !== target ? (
                      <p className="text-[0.6875rem] text-[var(--ink-muted)]">
                        {t("companion.plannedTime", { time: planned })}
                      </p>
                    ) : null}
                  </div>
                  <p className="flex shrink-0 items-center gap-1.5 text-[0.6875rem] text-[var(--ink-muted)]">
                    <span
                      aria-hidden
                      className={cn(
                        "size-1.5 rounded-full",
                        isFetching
                          ? "fp-now-dot bg-[var(--brand)]"
                          : "bg-[var(--ok)]",
                      )}
                    />
                    {ageSeconds != null
                      ? t("departures.updatedAgo", { seconds: ageSeconds })
                      : t("departures.updatedJustNow")}
                  </p>
                </div>
              </div>

              {/*
                Naechster Halt und Ausstieg/Einstieg samt Karten-Knopf: die
                Zeilen stehen auf einer Ebene (Icon links, Label oben,
                Haltestelle darunter). Der Karten-Knopf bleibt rechts daneben.
              */}
              <div className="mt-2 flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-2">
                  {nextStop ? (
                    <StopBoxRow
                      icon="arrow-right"
                      label={t("companion.nextStop")}
                      name={nextStop.name}
                      testId="companion-next-stop"
                    />
                  ) : null}
                  <StopBoxRow
                    icon="map-pin"
                    label={stopLabel}
                    name={stopRow?.name ?? activeLeg.to.name}
                    testId="companion-focus-stop"
                  />
                </div>
                {onShowMap || onShowCompass ? (
                  <div className="flex shrink-0 items-center gap-1">
                    {onShowMap && mapCoords ? (
                      <button
                        type="button"
                        onClick={() => onShowMap(mapCoords)}
                        aria-label={t("companion.showMap")}
                        title={t("companion.showMap")}
                        className="grid size-9 shrink-0 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                      >
                        <Icon name="map" size={16} />
                      </button>
                    ) : null}
                    {/*
                      Kompass neben dem Karten-Knopf: holt die Karte nach vorn
                      (mobil auf peek) und legt die Rose mit dem Pfeil zum
                      naechsten Halt darueber.
                    */}
                    {onShowCompass ? (
                      <button
                        type="button"
                        data-testid="companion-compass-button"
                        onClick={onShowCompass}
                        aria-label={t("companion.compassOpen")}
                        title={t("companion.compassOpen")}
                        aria-pressed={compassOpen}
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-full border border-[var(--line)] hover:bg-[var(--brand-soft)]",
                          compassOpen
                            ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                            : "bg-[var(--surface)] text-[var(--brand)]",
                        )}
                      >
                        <Icon name="compass" size={16} />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Meldung und Haltezahl unter der Zeile: ueber die volle Breite,
                  nicht in der schmalen Spalte neben „Karte anzeigen". */}
              <div className="mt-1.5 space-y-1.5 text-sm">
                {/* Am Ziel entfaellt die Haltezahl — dort ist sie sinnlos. */}
                {state.phase === "done" ? null : !walk && stopsLeft > 0 ? (
                  <p className="flex items-center gap-2 text-[var(--ink-muted)]">
                    <Icon name="route" size={16} className="shrink-0" />
                    {stopsLeft === 1
                      ? t(
                          isLastLeg
                            ? "companion.stopsLeftGoalOne"
                            : "companion.stopsLeftTransferOne",
                        )
                      : t(
                          isLastLeg
                            ? "companion.stopsLeftGoal"
                            : "companion.stopsLeftTransfer",
                          { count: stopsLeft },
                        )}
                  </p>
                ) : null}
                {important ? (
                  <p className="flex items-start gap-2 text-[var(--ink-muted)]">
                    <Icon
                      name="triangle-alert"
                      size={16}
                      className="mt-0.5 shrink-0 text-[var(--delay)]"
                    />
                    <span className="min-w-0">
                      <span className="font-semibold text-[var(--ink)]">
                        {important.title}
                      </span>
                      {important.body ? <> · {important.body}</> : null}
                    </span>
                  </p>
                ) : null}
                {error ? (
                  <p className="text-xs text-[var(--delay)]">
                    {t("results.failed")}
                  </p>
                ) : null}
              </div>

              {showBoarded || showAlighted ? (
                <div
                  className={cn(
                    "mt-2 grid gap-2",
                    showAlighted ? "grid-cols-2" : "grid-cols-1",
                  )}
                >
                  {showBoarded ? (
                    <button
                      type="button"
                      onClick={() => controller.correct("boarded")}
                      className="inline-flex min-h-9 items-center justify-center gap-1 rounded-[var(--radius-pill)] bg-[var(--brand)] px-2 text-[0.6875rem] font-semibold leading-tight text-[var(--on-line)]"
                    >
                      <Icon
                        name="circle-check"
                        size={14}
                        className="shrink-0"
                      />
                      {walk
                        ? t("companion.walkStartedAction")
                        : t("companion.boarded")}
                    </button>
                  ) : null}
                  {showAlighted ? (
                    <>
                      <button
                        type="button"
                        onClick={() => controller.correct("alighted")}
                        className="inline-flex min-h-9 items-center justify-center gap-1 rounded-[var(--radius-pill)] bg-[var(--brand)] px-2 text-[0.6875rem] font-semibold leading-tight text-[var(--on-line)]"
                      >
                        <Icon
                          name="circle-check"
                          size={14}
                          className="shrink-0"
                        />
                        {walk
                          ? t("companion.arrivedAction")
                          : t("companion.alighted")}
                      </button>
                      {/*
                        Korrektur erst WENN die Etappe laeuft: macht eine
                        falsche (auch automatische) Einstiegserkennung
                        rueckgaengig. Vor dem Einstieg waere der Knopf
                        wirkungslos (gemeldet 18.12.).
                      */}
                      <button
                        type="button"
                        onClick={() => controller.correct("not-boarded")}
                        className="inline-flex min-h-9 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--line)] px-2 text-center text-[0.6875rem] font-medium leading-tight text-[var(--ink)]"
                      >
                        {walk
                          ? t("companion.notWalked")
                          : t("companion.notBoarded")}
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}

              {/*
                Am Ziel stehen beide Wege direkt in der Karte: neu planen oder
                den Begleiter beenden. Unten in der Fusszeile waeren sie erst
                nach dem Scrollen zu sehen (gemeldet 18.12.).
              */}
              {state.phase === "done" ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {onReplan ? (
                    <button
                      type="button"
                      onClick={onReplan}
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-pill)] bg-[var(--brand)] px-2.5 text-[0.8125rem] font-semibold text-[var(--on-line)]"
                    >
                      <Icon name="rotate-ccw" size={16} />
                      {t("companion.replan")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      controller.stop();
                      onClose();
                    }}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-pill)] border border-[var(--line)] px-2.5 text-[0.8125rem] font-medium text-[var(--ink)]"
                  >
                    <Icon name="x" size={16} className="shrink-0" />
                    {t("companion.stop")}
                  </button>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* Am Ziel: Fahrt steht im Fahrtenbuch (und ggf. neues Abzeichen). */}
        {state.phase === "done" ? <JourneyDoneCard planId={plan.id} /> : null}

        {/* ---------------------------------------------------------- Meldungen */}
        {notices.length > 0 && !noticesHidden ? (
          <section
            data-testid="companion-notices"
            aria-label={t("companion.notices")}
            className="rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)] px-4 py-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
                <Icon
                  name="triangle-alert"
                  size={15}
                  className="shrink-0 text-[var(--delay)]"
                />
                {t("companion.notices")}
              </h2>
              <button
                type="button"
                data-testid="companion-notices-hide"
                onClick={() => setNoticesHidden(true)}
                aria-label={t("companion.noticesHide")}
                title={t("companion.noticesHide")}
                className="-mr-1 grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
              >
                <Icon name="x" size={16} />
              </button>
            </div>
            <ul className="mt-1.5 space-y-2">
              {notices.map((notice) => (
                <CompanionNotice key={noticeKey(notice)} notice={notice} />
              ))}
            </ul>
          </section>
        ) : null}

        {/* -------------------------------------------------------- Reiseverlauf */}
        <section
          ref={legSectionRef}
          data-testid="companion-timeline"
          onPointerDown={onTimelinePointerDown}
          onPointerUp={onTimelinePointerUp}
          onPointerCancel={onTimelinePointerCancel}
          className="touch-pan-y overflow-hidden rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2">
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              {t("companion.timeline")}
            </h2>
            <span className="text-xs text-[var(--ink-muted)]">
              {t("companion.sections", { count: plan.legs.length })}
            </span>
          </div>

          {selectedLeg && selectedFirst && selectedLast ? (
            <div
              key={selected}
              className={cn(
                "px-3 pb-3 pt-2.5",
                slideDir === "right" && "fp-leg-in fp-leg-in-right",
                slideDir === "left" && "fp-leg-in fp-leg-in-left",
              )}
            >
              {/* Fahrtenkopf: ohne Karte und ohne Achse — er ist kein Halt. */}
              <div className="pb-0.5">
                <div className="flex items-center gap-2">
                  <LineBadge
                    line={selectedLeg.line}
                    product={selectedLeg.product}
                    mot={selectedLeg.mot}
                    modeType={selectedLeg.modeType}
                    code={selectedLeg.code}
                    symbol={selectedLeg.symbol}
                    durationMin={selectedDuration ?? undefined}
                    icon
                    // Der Titel darunter sagt den Fußweg vollständig an.
                    spoken="none"
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      aria-hidden={selectedLeg.walk ? true : undefined}
                      className="block truncate text-sm font-medium text-[var(--ink)]"
                    >
                      {selectedLeg.walk
                        ? t("companion.walkTo", {
                            stop: shortStopName(selectedLeg.to.name),
                          })
                        : selectedLeg.direction || "–"}
                    </span>
                    {selectedLeg.walk ? (
                      <span className="sr-only">
                        {walkPhrase(selectedLeg.to.name, selectedDuration)}
                      </span>
                    ) : null}
                    <span className="block text-xs text-[var(--ink-muted)]">
                      {!selectedLeg.walk && selectedDuration != null ? (
                        <span className="inline-flex items-center gap-1">
                          <Icon name="clock" size={12} className="shrink-0" />
                          <span aria-hidden="true">
                            {t("companion.duration", { duration: formatDuration(selectedDuration) })}
                          </span>
                          <span className="sr-only">
                            {t("companion.duration", { duration: spokenDuration(t, selectedDuration) })}
                          </span>
                        </span>
                      ) : null}
                      {selectedStatus === "cancelled" ? (
                        <span className="ml-1 font-semibold text-[var(--delay)]">
                          · {t("companion.phase.cancelled")}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </div>
              </div>

              {/* Klare Trennung zwischen Fahrtenkopf und Perlenkette. */}
              <div
                aria-hidden
                className="my-2.5 border-t border-dashed border-[var(--line)]"
              />

              <StopLine
                row={selectedFirst}
                role={selectedStartRole}
                color={selectedColor}
                platformKey={selectedPlatformKey}
                top
                t={t}
              />

              {showVehicle && currentIndex === 0 ? vehicleRow : null}

              {selectedRows.slice(1, -1).map((row, index) => (
                <Fragment key={`${row.name}-${index}`}>
                  <StopLine
                    row={row}
                    role={roleOfRow(row.status)}
                    color={selectedColor}
                    platformKey={selectedPlatformKey}
                    t={t}
                  />
                  {showVehicle && currentIndex === index + 1
                    ? vehicleRow
                    : null}
                </Fragment>
              ))}

              <StopLine
                row={selectedLast}
                role={selectedEndRole}
                color={selectedColor}
                platformKey={selectedPlatformKey}
                bottom
                t={t}
              />

              {!selectedIsLast ? (
                <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
                  <div className="relative flex items-start justify-center pt-1">
                    <span
                      aria-hidden
                      className="h-6 w-[3px] rounded-full bg-[var(--line)]/60"
                    />
                  </div>
                  <div className="py-1.5">
                    <p className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                      <Icon name="repeat" size={12} />
                      {waitNext != null && waitNext > 0
                        ? t("detail.transferWait", { min: waitNext })
                        : t("detail.transfer")}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {/*
          Wisch-Indikator: ein Punkt je Abschnitt, der aktive breiter und in der
          Markenfarbe — dieselbe Formensprache wie der Indikator der beiden
          Suchmasken. Er steht direkt unter dem Reiseverlauf und ueber den
          Knoepfen (Wunsch 20.12.): dort sieht man beim Wischen des Verlaufs, wo
          man ist. Die Punkte springen auch direkt zum Abschnitt; bei einer
          einzigen Etappe entfaellt er.
        */}
        {plan.legs.length > 1 ? (
          <div
            data-testid="companion-leg-indicator"
            className="mt-1 flex h-5 items-center justify-center gap-1 py-0.5"
          >
            {plan.legs.map((entry) => (
              <button
                key={entry.index}
                type="button"
                onClick={() => go(entry.index)}
                aria-label={t("companion.legDot", { index: entry.index + 1 })}
                aria-pressed={selected === entry.index}
                className="grid h-4 place-items-center px-1.5"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "block h-1 rounded-full",
                    selected === entry.index ? "w-4 bg-[var(--brand)]" : "w-1 bg-[var(--line)]",
                  )}
                />
              </button>
            ))}
          </div>
        ) : null}

        {/* ------------------------------------------------------------ Fusszeile */}
        {state.phase === "done" ? null : (
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                controller.stop();
                onClose();
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--line)] px-3.5 text-sm font-medium text-[var(--ink-muted)]"
            >
              <Icon name="x" size={16} />
              {t("companion.stop")}
            </button>
          </div>
        )}
      </SheetBody>

      <div className="shrink-0 border-t border-[var(--line)] bg-[var(--surface)] px-4 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => go(selected - 1)}
            disabled={selected <= 0}
            aria-label={t("companion.prevLeg")}
            className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] disabled:opacity-40 hover:bg-[var(--canvas)]"
          >
            <Icon name="arrow-left" size={16} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-center text-xs font-semibold text-[var(--ink-muted)]">
              {t("companion.legOf", {
                index: selected + 1,
                count: plan.legs.length,
              })}
            </p>
            <div className="fav-scroll fav-scroll--quiet mt-1 flex">
              <div className="mx-auto flex gap-1.5">
                {plan.legs.map((entry) => (
                  <button
                    key={entry.index}
                    type="button"
                    aria-pressed={selected === entry.index}
                    onClick={() => go(entry.index)}
                    className={cn(
                      // Enger wie die Verbindungsliste: kein breiter Knopf-
                      // Rand um jedes Badge (gemeldet 18.12.).
                      "flex shrink-0 items-center gap-1 rounded-full px-1 py-0.5",
                      selected === entry.index
                        ? "bg-[var(--brand-soft)] font-semibold text-[var(--ink)]"
                        : "text-[var(--ink-muted)]",
                    )}
                  >
                    <LineBadge
                      line={entry.line}
                      product={entry.product}
                      mot={entry.mot}
                      modeType={entry.modeType}
                      code={entry.code}
                      symbol={entry.symbol}
                      durationMin={
                        clockMinutes(entry.from.planned) != null &&
                        clockMinutes(entry.to.planned) != null
                          ? clockDelta(
                              clockMinutes(entry.to.planned)!,
                              clockMinutes(entry.from.planned)!,
                            )
                          : undefined
                      }
                      icon
                      // Nur die Dauer: „Fußweg" steht schon im Titel oben.
                      spoken="duration"
                    />
                    <span className="sr-only">
                      {t("companion.legOf", {
                        index: entry.index + 1,
                        count: plan.legs.length,
                      })}
                    </span>
                    {entry.index === state.legIndex ? (
                      <span
                        aria-hidden
                        className="size-1.5 rounded-full bg-[var(--brand)]"
                      />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => go(selected + 1)}
            disabled={selected >= plan.legs.length - 1}
            aria-label={t("companion.nextLeg")}
            className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] disabled:opacity-40 hover:bg-[var(--canvas)]"
          >
            <Icon name="arrow-right" size={16} />
          </button>
        </div>
      </div>
    </Sheet>
  );
}
