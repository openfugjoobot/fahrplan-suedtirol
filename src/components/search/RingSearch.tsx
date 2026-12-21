"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { Stop } from "@/domain/stop";
import { MAX_FAVORITES, storage } from "@/lib/storage";
import { placePrefix, stripPlacePrefix, withPlacePrefix } from "@/lib/efaPlace";
import { Icon } from "@/components/ui/Icon";
import { stopIcon } from "@/components/ui/stopIcon";
import { STOP_NODE_BASE, STOP_NODE_HIGHLIGHT, STOP_NODE_IDLE } from "./stopNode";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/cn";
import { buildRingNodes } from "./ringNodes";
import {
  bandPath,
  createBand,
  stepBand,
  straightBandPath,
  type Vec2,
} from "./chainBand";
import type { SearchOptions } from "@/domain/searchOptions";
import { FilterControls } from "./FilterControls";
import { ModeButtons } from "./ModeButtons";
import { DEFAULT_FILTERS, activeFilterCount } from "./filters";
import { StopCombobox } from "./StopCombobox";

/** Vor dem ersten Bild messen, ohne beim Server-Rendern zu warnen. */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Kennung der Mitte (eigener Standort) — kein Halt. */
const HERE_ID = "__here__";
/** Kennung des Plus-Platzes: dort beginnt die Suche nach einem neuen Favoriten. */
const ADD_ID = "__add__";
/** Kennung der Lupe: dort beginnt die Suche nach einem temporären Halt. */
const SEARCH_ID = "__search__";

/** Welche Art von Suche das Dropdown der Schnellwahl gerade anbietet. */
type PickerMode = "search" | "favorite";
/** Mittelpunkt des Rings in Prozent der (quadratischen) Buehne. */
const RING_CENTER = { x: 50, y: 45 };
/**
 * Offene Schnellwahl: Platz fuer den Ring mit bis zu fuenf Kreisen samt
 * Beschriftung (in rem, damit er mit der Schriftgroesse mitwaechst). Das Panel
 * selbst hat keine feste Mindesthoehe mehr und schrumpft bei weniger Kreisen
 * (waagerechte Zeile bzw. gemessene Ringhoehe) auf den tatsaechlichen Inhalt.
 */
const EXPANDED_STAGE_HEIGHT_REM = 16.319;
/** Platz unter dem tiefsten Kreismittelpunkt fuer Name/Ort (rem). */
const RING_LABEL_ROOM_REM = 3.75;

/**
 * Zugeklappte Zeile: dieselbe Hoehe wie die zugeklappte Suchmaske.
 *
 * Die Maske ist jetzt 6,625rem hoch (zwei 2,75rem-Felder, 0,375rem Abstand,
 * oben/unten je 0,375rem Polster). Die Karte hat oben/unten ebenfalls
 * 0,375rem Polster, also bleibt fuer die Buehne 5,875rem. In rem, damit die
 * Hoehe mit der Schriftgroesse mitwaechst wie bei der Maske.
 */
const ROW_STAGE_HEIGHT = 5.875;
const ROW_STAGE_HEIGHT_CSS = `${ROW_STAGE_HEIGHT}rem`;
/** Mindestabstand der Zeile zum Panel-Innenrand (rem, skaliert mit der Schrift). */
const ROW_INSET_REM = 0.2;
/** Kreisdurchmesser in der Zeile: kleine (size-10) bzw. grosse (size-12) Kreise. */
const ROW_DIAMETER_SMALL_REM = 2.5;
const ROW_DIAMETER_BIG_REM = 3;
/** Abstand Kreismitte -> Oberseite der Beschriftung (`top-6`/`top-7`). */
const ROW_LABEL_OFFSET_SMALL_REM = 1.5;
const ROW_LABEL_OFFSET_BIG_REM = 1.75;
/**
 * Hoechstens so weit auseinander: bei wenigen Kreisen standen sie sonst an
 * den Raendern der Leiste (gemeldet 17.12.). Darueber ruecken sie mittig
 * zusammen.
 */
const ROW_STEP_MAX = 96;
/**
 * Waagerechte Zeile (leere Favoriten: nur eigener Standort und Lupe): so hoch
 * wie die aufgeklappte Suchmaske ohne Favoriten und Verlauf. Die Maske ist
 * dort 10,875 rem hoch (p-3, zwei Felder, Knopfreihe); die Schnellwahl bringt
 * p-2, Abstand und Knopfreihe mit 4,5 rem mit — fuer die Buehne bleiben also
 * 6,375 rem. In rem, damit die Hoehe mit der Schriftgroesse mitwaechst.
 */
const HORIZONTAL_STAGE_HEIGHT_REM = 6.375;
/** Hoechstens so viele Favoriten stehen am Ring (plus eigene Mitte). */
const RING_MAX = 5;
/* Favoriten sofort beim erneuten Einhaengen (Wechsel von der Maske) — sonst
   fehlen die Ring-Kreise im ersten Frame und die Karte springt in der Hoehe. */
let ringFavoritesCache: Stop[] | null = null;
/** So lange muss man einen Kreis halten, um ihn zu entfernen (ms). */
const LONG_PRESS_MS = 550;
/** Zwei Tipps auf denselben Kreis innerhalb dieser Zeit = Doppeltipp (ms). */
const DOUBLE_TAP_MS = 450;
/**
 * Die Buehne wird oben buendig am obersten Kreis zugeschnitten — zusaetzliche
 * Luft oben kostete nur Hoehe.
 */
const RING_PAD_TOP = 0;
/**
 * Kreis einer NICHT angezeigten Suche: er tritt hinter den Faden zurueck.
 * Dieselbe Optik wie die ausgegrauten Haltestellen auf der Karte, sobald eine
 * Route gezeigt wird (`applyDim`: grayscale plus 45 % Deckkraft). `z-0` legt
 * ihn unter den Faden (SVG `z-10`); beim Anfassen kommt er wieder nach vorn und
 * in Farbe, damit man sieht, dass er antippbar ist.
 */
const DIM_NODE =
  "z-0 opacity-[0.45] grayscale hover:z-20 hover:opacity-100 hover:grayscale-0 focus-within:z-20 focus-within:opacity-100 focus-within:grayscale-0";

/**
 * rAF mit setTimeout-Fallback: In jsdom (Tests) ohne `pretendToBeVisual` fehlt
 * `requestAnimationFrame` — ohne Fallback startete der Faden gar nicht.
 */
function scheduleFrame(cb: (now: number) => void): number {
  const r = typeof window !== "undefined" ? window.requestAnimationFrame : undefined;
  return typeof r === "function"
    ? r.call(window, cb)
    : (setTimeout(() => cb(performance.now()), 16) as unknown as number);
}
function cancelFrame(id: number): void {
  const c = typeof window !== "undefined" ? window.cancelAnimationFrame : undefined;
  if (typeof c === "function") c.call(window, id);
  else clearTimeout(id);
}

/** „Bewegung reduzieren": dann bleibt der Faden statisch. */
function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true
  );
}

/** Was die Schnellwahl an Suchoptionen mitgibt (wie die Maske). */
export interface RingSearchMeta {
  date: string;
  time: string;
  arrival: boolean;
  options: SearchOptions;
}

export interface RingSearchProps {
  /** Eigener Standort als Ort; ohne ihn gibt es keine Mitte. */
  here: Stop | null;
  /**
   * Escape verlaesst den Ring und zeigt wieder die Suchmaske. Umgeschaltet
   * wird sonst in den Einstellungen (Wunsch 16.12.).
   */
  onShowMask: () => void;
  onSearch: (from: Stop, to: Stop, meta: RingSearchMeta) => void;
  /**
   * Mitte noch unbekannt: erneut orten (auch die Berechtigung wird erneut
   * angefragt). Eine Verbindung vom eigenen Standort gibt es erst, wenn er
   * wirklich ermittelt ist.
   */
  onLocateHere?: () => void;
  /** Ortung ist gescheitert (Zeitlimit, Berechtigung entzogen). */
  locationError?: boolean;
  /**
   * Doppeltipp auf einen Kreis: Abfahrten von dort anzeigen. `meta` traegt
   * Uhrzeit, Abfahrt/Ankunft und Filter aus der Schnellwahl.
   */
  onDepartures?: (stop: Stop, meta: RingSearchMeta) => void;
  /**
   * Die Halte der angezeigten Suche. Zugeklappt bleiben sie eingekreist und
   * mit einem durchhaengenden Faden verbunden — wie eine Kette (Wunsch 17.12.).
   */
  fromId?: string | null;
  toId?: string | null;
  /**
   * Start und Ziel der angezeigten Suche als Halt. Der Ring kennt nur seine
   * eigenen Kreise — wer in der Maske oder auf der Karte gewaehlt hat, liegt
   * nicht darauf. Ohne diese Halte fand „Uhrzeit/Filter geaendert" kein Ziel
   * und loeste keine neue Suche aus (gemeldet 18.12.).
   */
  fromStop?: Stop | null;
  toStop?: Stop | null;
  /** Zugeklappt (wenn eine Suche angezeigt wird): Kreise in einer Zeile. */
  compact: boolean;
  /** Leiste antippen: Ring wieder aufklappen. */
  onExpand: () => void;
  /**
   * Uhrzeit- oder Filterfeld aufgeklappt (`true`) bzw. wieder zu (`false`) —
   * der Aufrufer blendet dann die Sheets aus, damit die Karte den Platz hat
   * (Wunsch 17.12.).
   */
  onTrayOpen?: (open: boolean) => void;
  /**
   * Doppelklick auf eine leere Stelle des Rings: zur Suchmaske wechseln
   * (Wunsch 17.12.). Kreise, Lupe und Plus sind ausgenommen — dort ist der
   * Doppeltipp schon die Abfrage.
   */
  onSwitchMode?: () => void;
  /**
   * Verkehrsmittelfilter umgeschaltet. Der Aufrufer sucht dann mit dem
   * aktuellen Start/Ziel neu — wie in der Maske, wo Filter aendern eine
   * neue Suche ausloest (gemeldet 18.12.).
   */
  onOptionsChange?: (meta: RingSearchMeta) => void;
}

interface DragState {
  fromId: string;
  x: number;
  y: number;
  targetId: string | null;
}

/** Zustand des Fadens: Endpunkt als Feder, Biegung als gedaempfte Schwingung. */
interface ThreadState {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  bend: number;
  bendVel: number;
  last: number;
  raf: number;
}

/**
 * Ein Halt am Ring: Kreis mit Verkehrsmittel-Symbol, Name und Ort darunter.
 * Bewusst ohne Abfahrtszeit — die Minuten dort brachten keinen Zusatzwert
 * und kosteten je Kreis einen eigenen EFA-Abruf (Wunsch 16.12.).
 */
/*
  EIN Satz Klassen fuer alle Kreise der Schnellwahl — Standort, Halte und
  Plus. Vorher hatte der Standort eine eigene, breitere Umrandung
  (`ring-4`), waehrend die Halte `ring-2` trugen; jetzt ist die Umrandung
  ueberall dieselbe (gemeldet 18.12.).
*/
const NODE_BUTTON = `absolute left-0 top-0 z-20 -translate-x-1/2 -translate-y-1/2 ${STOP_NODE_BASE}`;
const NODE_IDLE = STOP_NODE_IDLE;
const NODE_HIGHLIGHT = STOP_NODE_HIGHLIGHT;
const NODE_GOAL = "border-[var(--brand)] bg-[var(--brand)] text-[var(--on-line)]";
const NODE_GOAL_HIGHLIGHT =
  "border-[var(--brand)] bg-[var(--brand)] text-[var(--on-line)] ring-2 ring-[var(--brand-soft)]";

function RingNode({
  stop,
  x,
  y,
  labelWidth,
  small,
  compact,
  selected,
  goal,
  dimmed,
  removing,
  onRemove,
  active,
  source,
  targeting,
  snapped,
  onDown,
  onTap,
}: {
  stop: Stop;
  /** Position in Prozent der Buehne — Ring oder (zugeklappt) Zeile. */
  x: number;
  y: number;
  /** Zugeklappte Zeile: dort steht nur der Name, kein Ort darunter. */
  compact: boolean;
  /** Zugeklappt: Breite eines Platzes in der Zeile, damit die Namen passen. */
  labelWidth?: number;
  /** Zugeklappt: etwas kleinerer Kreis, damit alle in die Zeile passen. */
  small?: boolean;
  /** Halt der angezeigten Suche: bleibt eingekreist. */
  selected?: boolean;
  /** Ziel der Suche: gefuellt blau, Start bleibt hell (wie in der Perlenkette). */
  goal?: boolean;
  /** Nicht Teil der angezeigten Suche: tritt hinter den Faden zurueck. */
  dimmed?: boolean;
  /** Nach langem Halten: Minus zum Entfernen zeigen. */
  removing?: boolean;
  onRemove?: () => void;
  active: boolean;
  /** Aus diesem Kreis wird gerade gezogen (Ring wie Start/Ziel). */
  source: boolean;
  /** Ueber diesem Kreis steht der Finger beim Ziehen (nur Ring, keine Groesse). */
  targeting: boolean;
  /** Der Faden rastet hier ein (Ring wie Start/Ziel, keine Groesse). */
  snapped: boolean;
  onDown: (event: ReactPointerEvent<HTMLButtonElement>, id: string) => void;
  onTap: (id: string) => void;
}) {
  /*
    Favoriten liegen MIT Orts-Praefix im Speicher („Bozen, Busbahnhof") —
    angezeigt wird wie in der Vorschlagsliste der kurze Name, der Ort steht
    klein darunter. Fehlt `place` (aeltere Eintraege), wird er aus dem Praefix
    gelesen.
  */
  const t = useT();
  const place = stop.place ?? placePrefix(stop.name) ?? "";
  const name = stripPlacePrefix(stop.name, place);
  const label = withPlacePrefix(place, name);
  /*
    Aufgeklappt steht der Ort unter JEDEM Halt, auch unter Bahnhoefen
    (Wunsch 18.12.). Nur in der zugeklappten Zeile entfaellt er, weil dort
    kein Platz ist.
  */
  const placeSinnvoll = !compact;
  /*
    Umrandete/hervorgehobene Kreise bleiben VOR dem Faden (z-[26] > z-[25]):
    der Faden soll zwar ueber normale Kugeln laufen, sich aber unter die
    markierten Start-/Zielkreise legen (Wunsch 17.12.).
  */
  const hervorgehoben = selected || active || source || targeting || snapped || removing;
  /*
    Das Ziel sieht schon WAEHREND der Auswahl blau aus: unter dem Finger
    (targeting) und nach der Wahl (snapped), nicht erst wenn `toId`
    gesetzt ist (gemeldet 18.12.).
  */
  const goalLook = Boolean(goal || targeting || snapped);

  return (
    <div
      data-ring-id={stop.id}
      data-dim={dimmed ? "1" : undefined}
      data-selected={selected || active ? "1" : undefined}
      data-goal={goalLook ? "1" : undefined}
      className={cn("ring-node absolute", dimmed ? DIM_NODE : hervorgehoben ? "z-[26]" : "z-20")}
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      {removing ? (
        <button
          type="button"
          aria-label={`${t("ring.remove")} ${name}`}
          title={t("ring.remove")}
          onClick={onRemove}
          style={{ left: small ? 14 : 17, top: small ? -14 : -17 }}
          className="absolute z-30 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[var(--cancel)] text-[var(--on-line)] shadow-[var(--shadow-panel)]"
        >
          <Icon name="minus" size={14} />
        </button>
      ) : null}
      <button
        type="button"
        aria-label={label}
        title={label}
        onPointerDown={(event) => onDown(event, stop.id)}
        onClick={() => onTap(stop.id)}
        className={cn(
          NODE_BUTTON,
          small ? "size-10" : "size-12",
          goalLook
            ? active || source || targeting || snapped || selected
              ? NODE_GOAL_HIGHLIGHT
              : NODE_GOAL
            : active || source || targeting || snapped || selected
              ? NODE_HIGHLIGHT
              : NODE_IDLE,
        )}
      >
        <Icon
          name={stopIcon(stop)}
          size={small ? 16 : 20}
          className={goalLook ? "text-[var(--on-line)]" : "text-[var(--brand)]"}
        />
      </button>
      {/*
        Wie in der Vorschlagsliste: Name oben, Ort darunter. Bewusst NICHT
        gekuerzt (mit „…" erkennt man den Halt nicht mehr) — lange Namen
        brechen um, statt zu verschwinden.
      */}
      <div
        className="ring-label absolute left-0 top-7 w-24 -translate-x-1/2 text-center"
        style={labelWidth ? { width: labelWidth } : undefined}
      >
        <p className="text-xs font-semibold leading-tight text-[var(--ink)]">{name}</p>
        {place && placeSinnvoll ? (
          <p className="ring-place text-[0.6875rem] leading-tight text-[var(--ink-muted)]">{place}</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Schnellwahl: Start und Ziel bequem per Ziehen (oder Antippen) waehlen.
 *
 * Nimmt den Platz der normalen Suchmaske ein (umschaltbar, Zustand gemerkt).
 * Mitte ist der eigene Standort, aussen bis zu fuenf Favoriten/zuletzt
 * gesuchte Halte. Die Verbindungslinie ist ein Faden: der Endpunkt folgt als
 * Feder mit Nachlauf, die Linie biegt sich (Pluck) und rastet mit
 * Ueberschwingen in der Zielhaltestelle ein. Danach oeffnet sich die normale
 * Verbindungssuche.
 */
export function RingSearch({
  here,
  onShowMask,
  onSearch,
  onDepartures,
  onLocateHere,
  locationError = false,
  fromId,
  toId,
  fromStop = null,
  toStop = null,
  compact,
  onExpand,
  onTrayOpen,
  onSwitchMode,
  onOptionsChange,
}: RingSearchProps) {
  const t = useT();
  const [favorites, setFavorites] = useState<Stop[]>(
    () => ringFavoritesCache ?? (typeof window === "undefined" ? [] : storage.favorites()),
  );
  const [pickedFrom, setPickedFrom] = useState<string | null>(null);
  /**
   * Suchfeld der Schnellwahl offen? `search` = Lupe (Auswahl wird temporär als
   * Kugel angelegt), `favorite` = Plus (Auswahl wird Favorit, wie bisher).
   */
  const [picker, setPicker] = useState<PickerMode | null>(null);
  /** Start, der beim Öffnen des Suchfelds schon gewählt war. */
  const [pickerSourceId, setPickerSourceId] = useState<string | null>(null);
  /**
   * Über die Lupe gewählter Halt: nur Komponenten-State, kein Favorit. Er
   * steht als normale Kugel am Ring und verschwindet nach Moduswechsel,
   * Neuladen oder langem Halten (Minus) wieder.
   */
  const [tempStop, setTempStop] = useState<Stop | null>(null);
  /** Info-Popover oben rechts offen? (Wunsch 17.12.) */
  const [infoOpen, setInfoOpen] = useState(false);
  const infoRef = useRef<HTMLDivElement | null>(null);
  /** Kreis, der per langem Halten zum Entfernen markiert ist. */
  const [removingId, setRemovingId] = useState<string | null>(null);
  const pressTimerRef = useRef<number>(0);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [locked, setLocked] = useState<{ fromId: string; toId: string } | null>(null);
  /*
    Zugeklappt bleiben die Kreise sichtbar: sie stehen dann nebeneinander in
    einer Zeile. Dafuer wird die Buehne auf Zeilenhoehe geschrumpft; die
    Kreise wandern per Uebergang von ihren Ringpositionen dorthin (Wunsch
    16.12.).
  */
  const [stageSize, setStageSize] = useState(0);
  /**
   * Erst nach dem ersten gemessenen Layout die Positions-Transitionen
   * einschalten. Sonst „faehrt" die Mitte (eigener Standort) beim Wechsel
   * aus der Suchmaske von ihrer Startposition in den Ring, statt dort zu
   * erscheinen (gemeldet 18.12.). Die Ring<->Zeile-Animation bleibt danach
   * unveraendert.
   */
  const [layoutReady, setLayoutReady] = useState(false);
  /**
   * Wurzel-Schriftgroesse in px (16/18/20 je nach Einstellung). Die Kreise
   * sind in rem gross; fuer die Positionsrechnung in der Zeile brauchen wir
   * den tatsaechlichen Durchmesser, sonst ueberlappen sie bei grosser Schrift.
   */
  const [remPx, setRemPx] = useState(() => {
    if (typeof window === "undefined" || typeof getComputedStyle !== "function") return 16;
    const wert = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return Number.isFinite(wert) && wert > 0 ? wert : 16;
  });
  /**
   * Tatsaechlich gemessene Hoehe der hoechsten Beschriftung in der
   * zugeklappten Zeile. Manche Halte zeigen keinen Ort, andere schon — mit
   * einem festen Schaetzwert waere die Gruppe mal zu hoch, mal zu tief.
   */
  const [rowLabelHeightPx, setRowLabelHeightPx] = useState(0);
  /**
   * Tatsaechliche Hoehe der hoechsten Beschriftung im aufgeklappten Ring.
   * Lange Namen belegen dort mehr als zwei Zeilen; ohne Messung rueckten
   * Kreis und Text in die Filterleiste darunter (gemeldet 19.12.).
   */
  const [ringLabelHeightPx, setRingLabelHeightPx] = useState(0);
  /*
    Dieselben Suchoptionen wie die Maske, direkt in der Karte unter dem
    Hinweis (Wunsch 17.12.): Verkehrsmittel, Uhrzeit, Abfahrt/Ankunft, Filter.
    Gespeichert wird unter denselben Schluesseln (`fahrplan:modes/filters`).
  */
  const [modes, setModes] = useState<Array<"train" | "bus" | "cable">>(["train", "bus", "cable"]);
  const [modesReady, setModesReady] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [manualDate, setManualDate] = useState(false);
  const [manualTime, setManualTime] = useState(false);
  const [arrival, setArrival] = useState(false);
  const [filters, setFilters] = useState<SearchOptions>(DEFAULT_FILTERS);
  const [showWhen, setShowWhen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const haloRef = useRef<SVGPathElement | null>(null);
  const chainLineRef = useRef<SVGPathElement | null>(null);
  const chainHaloRef = useRef<SVGPathElement | null>(null);
  /** Endpunkte der Kette in Prozent — der Physik-Effekt liest sie hier. */
  const chainEndpointsRef = useRef<{ a: Vec2; b: Vec2 } | null>(null);
  /** Die naechste angezeigte Kette beim Erscheinen anreissen (Loslassen). */
  const pluckRef = useRef(false);
  const threadRef = useRef<ThreadState | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const fromRef = useRef<string | null>(null);
  const movedRef = useRef(false);
  /** Bis hierhin folgt der Faden dem Finger 1:1 (kein Nachlauf beim Losziehen). */
  const seedUntilRef = useRef(0);
  /** Ein Pointer-Tipp hat schon gewaehlt — der nachfolgende `click` faellt weg. */
  const tapHandledRef = useRef(false);
  const onShowMaskRef = useRef(onShowMask);
  onShowMaskRef.current = onShowMask;
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  const onDeparturesRef = useRef(onDepartures);
  onDeparturesRef.current = onDepartures;
  const onLocateHereRef = useRef(onLocateHere);
  onLocateHereRef.current = onLocateHere;
  /** Letzter Tipp: gleicher Kreis innerhalb des Fensters = Doppeltipp. */
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);

  // Buehnenbreite messen: der Ring ist quadratisch, die Zeile ist flach.
  // Die erste Messung passiert vor dem ersten Paint, sonst waechst die Karte
  // beim Einhaengen sichtbar von der Fallback- auf die Ringhoehe.
  useIsoLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const messen = () => setStageSize(stage.getBoundingClientRect().width);
    messen();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setStageSize(entry.contentRect.width));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  /*
    Nach dem ersten gemessenen Layout (und einem Frame) Transitionen erlauben.
    Erst wenn Buehnenbreite UND Schriftgroesse stehen: sonst faehrt die Mitte
    („Dein Standort") beim Einblenden noch einmal von der Vorschau- in die
    endgueltige Position — genau die zusaetzliche Animation neben der Karte.
  */
  useEffect(() => {
    if (stageSize <= 0) return;
    const frame = scheduleFrame(() => setLayoutReady(true));
    return () => cancelFrame(frame);
  }, [stageSize, remPx]);

  // Wurzel-Schriftgroesse lesen und bei Wechsel der Schriftstufe nachziehen.
  useEffect(() => {
    const messen = () => {
      const wert = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
      if (Number.isFinite(wert) && wert > 0) setRemPx(wert);
    };
    messen();
    const observer = new MutationObserver(messen);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-text-size"],
    });
    window.addEventListener("resize", messen);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", messen);
    };
  }, []);

  // Suchoptionen der Maske uebernehmen und Aenderungen dort ablegen.
  useEffect(() => {
    const gespeicherteModi = storage.modes();
    if (gespeicherteModi && gespeicherteModi.length > 0) setModes(gespeicherteModi);
    setFilters(storage.filters() ?? DEFAULT_FILTERS);
    setModesReady(true);
  }, []);
  useEffect(() => {
    if (!modesReady) return;
    storage.setModes(modes);
  }, [modes, modesReady]);

  // „jetzt": Datum/Uhrzeit live, solange nichts von Hand gesetzt ist.
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      if (!manualDate) {
        setDate(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
      }
      if (!manualTime) setTime(`${pad(now.getHours())}:${pad(now.getMinutes())}`);
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [manualDate, manualTime]);

  /** Was die Suche mitbekommt: leere Zeit heisst „jetzt" (die API setzt ein). */
  const searchMeta = (): RingSearchMeta => ({
    date: manualDate ? date : "",
    time: manualTime ? time : "",
    arrival,
    options: { ...filters, modes },
  });

  useEffect(() => {
    ringFavoritesCache = favorites;
  }, [favorites]);

  // Halte frisch aus dem Speicher lesen — nur Favoriten, nicht der Verlauf.
  useEffect(() => {
    setFavorites(storage.favorites());
  }, [here?.id]);
  /*
    Die Halte am Ring: Favoriten plus die temporäre Kugel aus der Lupe. Der
    Temp-Halt steht am Ende; bei vollem Ring (fünf Halte) weicht der fünfte
    Favorit, damit die Temp-Kugel sichtbar bleibt.
  */
  const nodes = useMemo(() => {
    const basis = buildRingNodes(favorites, here?.id ?? null);
    if (!tempStop || tempStop.id === here?.id) return basis;
    const ohneTemp = basis.filter((node) => node.id !== tempStop.id);
    if (ohneTemp.length >= RING_MAX) {
      return [...ohneTemp.slice(0, RING_MAX - 1), tempStop];
    }
    return [...ohneTemp, tempStop];
  }, [favorites, here?.id, tempStop]);
  /**
   * Lupe: immer da, auch bei fünf Favoriten. Plus („Neuer Favorit") nur
   * aufgeklappt und solange einer der insgesamt sechs äußeren Plätze frei
   * bleibt (Wunsch 21.12.).
   */
  const canAdd = !compact && nodes.length < RING_MAX;
  const pickerPanelRef = useRef<HTMLDivElement | null>(null);


  // Unmount: rAF und Longpress-Timer sauber beenden.
  useEffect(() => () => {
    const running = threadRef.current;
    if (running) cancelFrame(running.raf);
    threadRef.current = null;
    window.clearTimeout(pressTimerRef.current);
  }, []);

  // Escape geht zurueck zur Maske — es sei denn, das Info-Popover ist offen:
  // dann schliesst der erste Escape nur das Popover.
  const infoOpenRef = useRef(false);
  infoOpenRef.current = infoOpen;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (infoOpenRef.current) {
        setInfoOpen(false);
        return;
      }
      onShowMaskRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /*
    Info-Popover: ein Tipp daneben oder Escape schliesst es (Wunsch 17.12.).
    Der Knopf selbst ist ausgenommen — er schaltet um, sonst schloesse der
    Tipp es und der naechste oeffnete es gleich wieder.
  */
  useEffect(() => {
    if (!infoOpen) return;
    const daneben = (event: PointerEvent) => {
      const ziel = event.target as HTMLElement | null;
      if (!ziel) return;
      if (infoRef.current?.contains(ziel) || ziel.closest("[data-ring-info]")) return;
      setInfoOpen(false);
    };
    document.addEventListener("pointerdown", daneben);
    return () => document.removeEventListener("pointerdown", daneben);
  }, [infoOpen]);

  /*
    Suchfeld fokussieren, sobald die Auswahl aufgeht: auf dem Telefon oeffnet
    das die Tastatur (Wunsch 17.12.).
  */
  useEffect(() => {
    if (!picker) return;
    const timer = window.setTimeout(() => {
      pickerPanelRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [picker]);

  // Zuklappen: einen laufenden Faden anhalten (kein rAF im Hintergrund).
  useEffect(() => {
    if (!compact) return;
    const s = threadRef.current;
    if (s) cancelFrame(s.raf);
    threadRef.current = null;
    pathRef.current?.setAttribute("d", "");
    haloRef.current?.setAttribute("d", "");
  }, [compact]);

  /*
    Andere (oder keine) angezeigte Suche: die Ziel-Markierung des letzten
    Laufs gilt nicht mehr. Ohne das blieb der Zielkreis nach dem Zuruecksetzen
    (X im Ergebnisblatt) eingekreist, obwohl gar keine Suche mehr lief
    (gemeldet 17.12.). Ab hier zeigt die Kette, welche Halte zur Suche gehoeren.
  */
  useEffect(() => {
    setLocked(null);
  }, [fromId, toId]);

  /*
    Uhrzeit oder Filter offen: die Karte wird hoch, die Sheets unten muessen
    weg (Wunsch 17.12.). Beim Verlassen des Rings wird zurueckgesetzt, sonst
    blieben die Sheets ausgeblendet.
  */
  const trayOpen = showWhen || showFilters;
  const trayRef = useRef(onTrayOpen);
  trayRef.current = onTrayOpen;
  useEffect(() => {
    trayRef.current?.(trayOpen);
  }, [trayOpen]);
  useEffect(() => () => trayRef.current?.(false), []);

  /*
    Doppelklick auf eine leere Stelle wechselt zur Suchmaske (Wunsch 17.12.).
    Kreise, Lupe, Plus und Bedienelemente sind ausgenommen: dort ist der Doppeltipp
    die Abfrage (Abfahrten). Nur im offenen Ring — zugeklappt ist die Leiste
    kein Ort zum Umschalten, ein Tipp klappt sie auf.
  */
  const wechsleBeiDoppelklick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (compact) return;
    const ziel = event.target as HTMLElement | null;
    if (
      ziel?.closest(
        "button, a, input, label, [data-ring-id], [data-add], [data-search], [data-ring-info], [role='option']",
      )
    ) {
      return;
    }
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    onSwitchMode?.();
  };

  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  /*
    Ist der Halt der eigene Standort? Die Mitte heisst intern `__here__`, in
    der Suche steht aber die GPS-Kennung (`here.id`) — beides muss zaehlen,
    sonst fehlt der Faden, wenn Standort Start oder Ziel ist (gemeldet 17.12.).
  */
  const isHere = (id: string | null | undefined): boolean =>
    id != null && (id === HERE_ID || (here?.id != null && id === here.id));
  const resolve = (id: string): Stop | null =>
    isHere(id) ? here : byId.get(id) ?? (fromStop?.id === id ? fromStop : toStop?.id === id ? toStop : null);

  /** Start und Ziel der angezeigten Suche — Grundlage jeder neuen Suche. */
  const aktuelleSuche = (): { from: Stop; to: Stop } | null => {
    const from = fromStop ?? (fromId ? resolve(fromId) : null);
    const to = toStop ?? (toId ? resolve(toId) : null);
    if (!from || !to || from.id === to.id) return null;
    return { from, to };
  };

  /*
    Aufgeklapptes Feld (Uhrzeit oder Filter) wieder zuklappen, sobald die
    letzte Aenderung durch ist. Solange es offen bleibt, sind die Blaetter
    unten ausgeblendet — die neue Suche lief zwar, war aber unsichtbar
    (gemeldet 18.12.). Die kurze Verzoegerung laesst mehrere Filtertipps und
    das Tippen der Uhrzeit zu. Ohne angezeigte Suche bleibt alles offen: dort
    gibt es nichts zu zeigen, und ein zuschnappendes Feld waere nur im Weg.
  */
  const trayTimerRef = useRef<number | null>(null);
  const trayZuklappen = () => {
    if (!aktuelleSuche()) return;
    if (trayTimerRef.current != null) window.clearTimeout(trayTimerRef.current);
    trayTimerRef.current = window.setTimeout(() => {
      trayTimerRef.current = null;
      setShowWhen(false);
      setShowFilters(false);
    }, 700);
  };
  useEffect(() => () => {
    if (trayTimerRef.current != null) window.clearTimeout(trayTimerRef.current);
  }, []);

  /*
    Zugeklappte Schnellwahl (Zeile): dort gibt es kein Feld mehr. Ohne das
    Zuruecksetzen blieb `onTrayOpen(true)` stehen, obwohl nichts mehr offen
    war — die Blaetter unten blieben unsichtbar (gemeldet 18.12.).
  */
  useEffect(() => {
    if (!compact) return;
    setShowWhen(false);
    setShowFilters(false);
  }, [compact]);

  /*
    Datum, Uhrzeit, „jetzt" oder Abfahrt/Ankunft geaendert: haengt eine
    Verbindung am Ring, wird sie damit neu gesucht (Wunsch 17.12.). Ohne
    angezeigte Suche gibt es nichts zu suchen — die Werte gelten dann fuer die
    naechste Wahl. Der Live-Tick der Uhr zaehlt nicht: `manualDate`/`manualTime`
    stehen dabei unveraendert auf false.
  */
  const whenSignatur = `${manualDate ? date : ""}|${manualTime ? time : ""}|${arrival}`;
  const letzteWhen = useRef<string | null>(null);
  useEffect(() => {
    if (letzteWhen.current === null) {
      letzteWhen.current = whenSignatur;
      return;
    }
    if (letzteWhen.current === whenSignatur) return;
    letzteWhen.current = whenSignatur;
    const suche = aktuelleSuche();
    if (!suche) return;
    onSearchRef.current(suche.from, suche.to, searchMeta());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whenSignatur]);

  /*
    Positionen in Prozent der Buehne. Zwei Layouts: der Ring (Mitte plus
    Radius) und — zugeklappt — die Zeile, in der Mitte und Halte
    nebeneinander stehen. Faden und Ziehen rechnen mit denselben Werten,
    deshalb funktionieren sie in beiden Zustaenden (Wunsch 16.12.).
  */
  /** Alle Plaetze am Ring — Lupe und ggf. Plus zaehlen mit. */
  const actionCount = 1 + (canAdd ? 1 : 0);
  const ringCount = nodes.length + actionCount;
  /*
    Alle Plaetze am Ring liegen gleichmaessig auf dem Kreis, der erste oben.
    Zwei Aktionskugeln teilen sich die unteren Plaetze: das Plus behaelt seinen
    bisherigen Platz „unten bis unten rechts" (Ziel 67,5°), die Lupe sitzt
    daneben unten links (Ziel 112,5°). Zugeklappt gibt es nur die Lupe; sie
    nimmt dann den Platz ein, den vorher das Plus hatte. Die Halte ruecken auf
    die uebrigen Plaetze, der oberste bleibt mittig.
  */
  const slotCount = nodes.length + actionCount;
  const slotAngle = (slot: number) => -90 + (slot * 360) / Math.max(1, slotCount);
  const nearestFreeSlot = (goal: number, belegt: Set<number>): number => {
    let best = -1;
    let bestDistance = Infinity;
    for (let slot = 0; slot < slotCount; slot += 1) {
      if (belegt.has(slot)) continue;
      const distance = Math.abs(((((slotAngle(slot) - goal) % 360) + 540) % 360) - 180);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = slot;
      }
    }
    return best;
  };
  const actionSlots = new Set<number>();
  const plusSlot = canAdd ? nearestFreeSlot(67.5, actionSlots) : -1;
  if (plusSlot >= 0) actionSlots.add(plusSlot);
  const searchSlot = nearestFreeSlot(canAdd ? 112.5 : 67.5, actionSlots);
  if (searchSlot >= 0) actionSlots.add(searchSlot);
  const stopSlots = Array.from({ length: slotCount }, (_, slot) => slot).filter(
    (slot) => !actionSlots.has(slot),
  );
  const stopAngle = (index: number) => slotAngle(stopSlots[index] ?? index);

  /*
    Radius so waehlen, dass der Ring samt Beschriftung in dieselbe Hoehe passt
    wie die aufgeklappte Suchmaske. Der tiefste Platz liegt je nach Anzahl der
    Halte unterschiedlich weit unten (sin des Winkels); ohne diese Rechnung
    waere der Ring bei vier Halten hoeher als bei fuenf.
  */
  const radiusPx = 1.5 * remPx;
  /*
    Der Ringradius nutzt etwas mehr von der Buehne als der alte Festplatz
    (2,5 statt 3,75 rem reserviert) — die Kugeln sitzen dadurch ein Stueck
    weiter aussen. Fuer die tatsaechliche Buehnenhoehe zaehlt weiterhin die
    gemessene Texthoehe: Abstand Kreis -> Text (top-7 = 1,75 rem) plus
    Textblock. So waechst die Buehne bei langen Namen nach unten, statt den
    Ring zu schrumpfen oder den Text in die Filterleiste laufen zu lassen.
  */
  const radiusLabelRoom = 2.5 * remPx;
  const fallbackRingLabelHeight =
    RING_LABEL_ROOM_REM * remPx - ROW_LABEL_OFFSET_BIG_REM * remPx;
  const labelRoom =
    ROW_LABEL_OFFSET_BIG_REM * remPx +
    (ringLabelHeightPx > 0 ? ringLabelHeightPx : fallbackRingLabelHeight);
  const targetStageHeight = EXPANDED_STAGE_HEIGHT_REM * remPx;
  const maxSin = Math.max(
    0,
    ...Array.from({ length: slotCount }, (_, slot) => Math.sin((slotAngle(slot) * Math.PI) / 180)),
  );
  const rawRadius =
    stageSize > 0
      ? ((targetStageHeight - radiusPx - radiusLabelRoom) * 100) /
        (stageSize * (1 + maxSin))
      : 32;
  const ringRadius = Math.max(18, Math.min(40, rawRadius));

  const pointAt = (angleDeg: number) => {
    const angle = (angleDeg * Math.PI) / 180;
    return {
      x: RING_CENTER.x + ringRadius * Math.cos(angle),
      y: RING_CENTER.y + ringRadius * Math.sin(angle),
    };
  };

  /**
   * Ringposition in Prozent der quadratischen Zeichenflaeche (`null` = Mitte).
   * `index === nodes.length` ist die Lupe, `nodes.length + 1` (nur
   * aufgeklappt) das Plus.
   */
  const ringSquare = (index: number | null) => {
    if (index === null) return { x: RING_CENTER.x, y: RING_CENTER.y };
    if (index === nodes.length) return pointAt(slotAngle(searchSlot));
    if (canAdd && index === nodes.length + 1) return pointAt(slotAngle(plusSlot));
    return pointAt(stopAngle(index));
  };
  /*
    Die Buehne wird oben und unten auf den Ring zugeschnitten: sonst bleibt je
    nach Anzahl der Halte eine weisse Flaeche uebrig (bei drei Kreisen lag der
    tiefste bei 62 %, darunter war nichts). Gerechnet wird in Pixeln, weil der
    Platz fuer den Namen darunter fest ist (Wunsch 17.12.).
  */
  const ringYs = [
    (ringSquare(null).y / 100) * stageSize,
    ...nodes.map((_, index) => (ringSquare(index).y / 100) * stageSize),
    (ringSquare(nodes.length).y / 100) * stageSize,
    ...(canAdd ? [(ringSquare(nodes.length + 1).y / 100) * stageSize] : []),
  ];
  /*
    Der oberste Kreis braucht seinen Radius — sonst steht er oben ueber.
    Ein negativer Versatz schiebt ihn gerade so weit nach unten in die Buehne
    (bei wenigen Halten mit kleinerem Winkel).
  */
  const ringShift =
    stageSize > 0 ? Math.min(...ringYs) - radiusPx - RING_PAD_TOP : 0;
  const ringHeight =
    stageSize > 0
      ? Math.max(
          targetStageHeight,
          Math.round((Math.max(...ringYs) + labelRoom - ringShift) * 100) / 100,
        )
      : 0;
  /** Ringkoordinaten (Prozent des Quadrats) auf die zugeschnittene Buehne legen. */
  const toStage = (point: { x: number; y: number }) => {
    if (stageSize === 0 || ringHeight === 0) return point;
    return {
      x: point.x,
      y: (((point.y / 100) * stageSize - ringShift) / ringHeight) * 100,
    };
  };

  /* Zeile: eigener Standort + Halte + Lupe (+ aufgeklappt das Plus). */
  const rowCount = nodes.length + 1 + 1 + (canAdd ? 1 : 0);
  /*
    Zugeklappt nur dann verkleinern, wenn die Zeile voll ist. Bis fuenf
    Kreise bleiben sie gross — erst ab sechs wird verkleinert (Wunsch 18.12.).
  */
  const rowSmall = compact && rowCount > 5;
  const largeCircle = ROW_DIAMETER_BIG_REM * remPx;
  const rowCircle =
    (rowSmall ? ROW_DIAMETER_SMALL_REM : ROW_DIAMETER_BIG_REM) * remPx;
  const rowInset = ROW_INSET_REM * remPx;
  const rowStageHeight = ROW_STAGE_HEIGHT * remPx;
  /*
    Vertikal die ganze Gruppe (Kreis + Beschriftung bis zur letzten Zeile)
    mittig in die Buehne legen. Die Hoehe der Beschriftung wird nach dem
    Layout gemessen (max. zwei Zeilen Name + Ort, siehe globals.css); der
    Schaetzwert gilt nur fuer den allerersten Frame.
  */
  const rowLabelOffset =
    (rowSmall ? ROW_LABEL_OFFSET_SMALL_REM : ROW_LABEL_OFFSET_BIG_REM) * remPx;
  const fallbackLabelHeight = rowSmall
    ? 3 * 9 * 1.15
    : 2 * 0.75 * remPx * 1.25 + 11 * 1.25;
  const rowLabelHeight =
    compact && rowLabelHeightPx > 0 ? rowLabelHeightPx : fallbackLabelHeight;
  const rowCenterY =
    (rowStageHeight + rowCircle / 2 - rowLabelOffset - rowLabelHeight) / 2;
  const rowY = (rowCenterY / rowStageHeight) * 100;
  /*
    Zeile: die Kreise nutzen die Panelbreite bis auf einen kleinen Rand und
    verteilen sich gleichmaessig; der Abstand richtet sich nach dem
    tatsaechlichen (rem-skalierten) Kreisdurchmesser, damit sie sich bei
    grosser Schrift nicht ueberlappen (gemeldet 18.12.).
  */
  const rowStep =
    rowCount > 1
      ? Math.min(
          ROW_STEP_MAX,
          Math.max(0, (stageSize - rowInset * 2 - rowCircle) / (rowCount - 1)),
        )
      : 0;
  /* Zugeklappt stehen die Kreise mittig, hoechstens `ROW_STEP_MAX` auseinander. */
  const rowStart = (stageSize - (rowStep * (rowCount - 1) + rowCircle)) / 2 + rowCircle / 2;
  const rowX = (slot: number) =>
    stageSize > 0 ? ((rowStart + slot * rowStep) / stageSize) * 100 : ((slot + 1) / (rowCount + 1)) * 100;
  /*
    Nur wenige Kreise (eigener Standort und die Lupe): Der Ring waere eine
    senkrechte Reihe (oben, Mitte, unten). Dann lieber nebeneinander. Ab drei
    aeusseren Kreisen steht die Mitte in der Mitte und die uebrigen liegen als
    Dreieck darum (Wunsch 17.12.).
  */
  const horizontal = ringCount <= 2;
  /*
    Waagerechte Zeile: Kreismitte so legen, dass Kreis (oben 1,5 rem) und
    Beschriftung (unten 1,75 rem Abstand plus gemessene Texthoehe) mittig in
    der Buehne stehen. Die gemessene Hoehe kommt nach dem ersten Layout; bis
    dahin gelten zwei Zeilen fuer „Favorit hinzufuegen".
  */
  const horizontalStageHeight = HORIZONTAL_STAGE_HEIGHT_REM * remPx;
  const horizontalRadius = 1.5 * remPx;
  const horizontalLabelHeight =
    ringLabelHeightPx > 0 ? ringLabelHeightPx : 2 * remPx;
  const horizontalCenterY =
    (horizontalStageHeight +
      horizontalRadius -
      (ROW_LABEL_OFFSET_BIG_REM * remPx + horizontalLabelHeight)) /
    2;
  const horizontalY =
    horizontalStageHeight > 0
      ? (horizontalCenterY / horizontalStageHeight) * 100
      : 32;
  /**
   * Zeile fuer wenige Kreise: mittig, hoechstens 110 px Abstand. Links und
   * rechts bleibt Platz fuer den Namen (halbe Labelbreite), sonst schneidet
   * der Kartenrand „Mein Standort" ab.
   */
  const H_LABEL_HALF = 48;
  const hRow = (() => {
    const usable = Math.max(largeCircle, stageSize - 2 * H_LABEL_HALF - largeCircle);
    const step = rowCount > 1 ? Math.min(110, usable / (rowCount - 1)) : 0;
    const total = step * (rowCount - 1) + largeCircle;
    const start = (stageSize - total) / 2 + largeCircle / 2;
    return {
      x: (slot: number) =>
        stageSize > 0 ? ((start + slot * step) / stageSize) * 100 : ((slot + 1) / (rowCount + 1)) * 100,
      /** Namen duerfen sich nicht ueberlagern: ein Platz ist so breit wie der Abstand. */
      lane: stageSize > 0 ? Math.max(largeCircle, Math.floor(step)) : undefined,
    };
  })();
  const nodePoint = (index: number) =>
    compact
      ? { x: rowX(index + 1), y: rowY }
      : horizontal
        ? { x: hRow.x(index + 1), y: horizontalY }
        : toStage(ringSquare(index));
  /** Die Lupe sitzt direkt nach den Halten (Ring wie Zeile). */
  const searchPoint = compact
    ? { x: rowX(nodes.length + 1), y: rowY }
    : horizontal
      ? { x: hRow.x(nodes.length + 1), y: horizontalY }
      : toStage(ringSquare(nodes.length));
  /** Das Plus sitzt am letzten Platz — nur aufgeklappt (Ring wie Zeile). */
  const addPoint = compact
    ? { x: rowX(nodes.length + 2), y: rowY }
    : horizontal
      ? { x: hRow.x(nodes.length + 2), y: horizontalY }
      : toStage(ringSquare(nodes.length + 1));
  /**
   * Breite eines Platzes in der Zeile in px — die Namen duerfen sich nicht
   * ueberlagern, aber auch nicht ueber den Panelrand hinauslaufen. Bei sehr
   * wenigen Kreisen bleibt dafuer Luft zum Kartenpolster (Wunsch 18.12.).
   */
  const laneWidth =
    stageSize > 0
      ? Math.min(
          120,
          Math.max(rowCircle, Math.floor(Math.min(rowStep, rowCircle + 4 * rowInset))),
        )
      : undefined;
  useIsoLayoutEffect(() => {
    if (!compact) {
      setRowLabelHeightPx(0);
      return;
    }
    const stage = stageRef.current;
    if (!stage) return;
    const labels = [...stage.querySelectorAll<HTMLElement>(".ring-label")];
    const max = labels.reduce((hoehe, el) => Math.max(hoehe, el.getBoundingClientRect().height), 0);
    if (max > 0) {
      setRowLabelHeightPx((vorher) => (Math.abs(vorher - max) < 0.25 ? vorher : max));
    }
  }, [compact, rowSmall, laneWidth, remPx, nodes, t]);
  useIsoLayoutEffect(() => {
    if (compact) {
      setRingLabelHeightPx(0);
      return;
    }
    const stage = stageRef.current;
    if (!stage) return;
    const labels = [...stage.querySelectorAll<HTMLElement>(".ring-label")];
    const max = labels.reduce((hoehe, el) => Math.max(hoehe, el.getBoundingClientRect().height), 0);
    if (max > 0) {
      setRingLabelHeightPx((vorher) => (Math.abs(vorher - max) < 0.25 ? vorher : max));
    }
  }, [compact, horizontal, remPx, nodes, t]);

  const positionOf = (id: string): { x: number; y: number } | null => {
    if (isHere(id))
      return compact
        ? { x: rowX(0), y: rowY }
        : horizontal
          ? { x: hRow.x(0), y: horizontalY }
          : toStage(ringSquare(null));
    const index = nodes.findIndex((node) => node.id === id);
    return index < 0 ? null : nodePoint(index);
  };

  // --------------------------------------------------------------- Faden
  const paint = (d: string) => {
    pathRef.current?.setAttribute("d", d);
    haloRef.current?.setAttribute("d", d);
  };

  const drawThread = (s: ThreadState) => {
    const dx = s.bx - s.ax;
    const dy = s.by - s.ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (s.ax + s.bx) / 2 + nx * s.bend;
    const my = (s.ay + s.by) / 2 + ny * s.bend;
    paint(`M ${s.ax} ${s.ay} Q ${mx} ${my} ${s.bx} ${s.by}`);
  };

  function stopThread() {
    const s = threadRef.current;
    if (s) cancelFrame(s.raf);
    threadRef.current = null;
    paint("");
  }

  function tick(now: number) {
    const s = threadRef.current;
    if (!s) return;
    const dt = Math.min(0.032, Math.max(0.001, (now - s.last) / 1000));
    s.last = now;

    /*
      Endpunkt als gedaempfte Feder (semi-implizites Euler): K steuert die
      Steifigkeit, C die Daempfung. Einheiten: Prozent der Buehne pro Sekunde.
    */
    const K = 200;
    const C = 15;
    s.vx += (K * (s.tx - s.bx) - C * s.vx) * dt;
    s.vy += (K * (s.ty - s.by) - C * s.vy) * dt;
    s.bx += s.vx * dt;
    s.by += s.vy * dt;

    /*
      Biegung wie ein Faden: das seitliche Nachhinken des Endpunkts zieht die
      Mitte zur Seite.
    */
    const dx = s.bx - s.ax;
    const dy = s.by - s.ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const lagPerp = (s.tx - s.bx) * nx + (s.ty - s.by) * ny;
    const bendTarget = Math.max(-16, Math.min(16, -lagPerp * 0.9));
    const KB = 120;
    const CB = 8;
    s.bendVel += (KB * (bendTarget - s.bend) - CB * s.bendVel) * dt;
    s.bend += s.bendVel * dt;

    drawThread(s);
    s.raf = scheduleFrame(tick);
  }

  function startThread(ax: number, ay: number, tx: number, ty: number) {
    const running = threadRef.current;
    if (running) cancelFrame(running.raf);
    threadRef.current = {
      ax,
      ay,
      bx: ax,
      by: ay,
      vx: 0,
      vy: 0,
      tx,
      ty,
      bend: 0,
      bendVel: 0,
      last: performance.now(),
      raf: 0,
    };
    threadRef.current.raf = scheduleFrame(tick);
  }

  function aimThread(tx: number, ty: number) {
    const s = threadRef.current;
    if (!s) return;
    s.tx = tx;
    s.ty = ty;
  }

  /**
   * Erste Bewegung: den Endpunkt direkt an den Finger setzen statt ihn erst
   * zur Feder auflaufen zu lassen. Sonst haengt der Faden beim Losziehen
   * sichtbar hinterher und wirkt „erst spaeter da" (Wunsch 16.12.).
   */
  function snapThread(tx: number, ty: number) {
    const s = threadRef.current;
    if (!s) return;
    s.tx = tx;
    s.ty = ty;
    s.bx = tx;
    s.by = ty;
    s.vx = 0;
    s.vy = 0;
  }

  const finalize = (fromId: string, toId: string) => {
    const from = resolve(fromId);
    const to = resolve(toId);
    const a = positionOf(fromId);
    const b = positionOf(toId);
    if (!from || !to || from.id === to.id || !a || !b) return;
    /*
      Band anreissen und den Faden SOFORT uebergeben — auch nach einem Tipp.
      Das frueher dazwischengeschaltete „Werfen" / Einrasten zog erst eine
      gerade Linie von A nach B, bevor die Schwingung begann (beim Ziehen am
      19.12. entfernt, beim Tippen am 21.12. gemeldet).
    */
    pluckRef.current = true;
    setPickedFrom(null);
    setDrag(null);
    // Neue Suche: eine offene Loesch-Markierung gehoert zur alten Ansicht.
    setRemovingId(null);
    setLocked({ fromId, toId });
    /*
      Faden weg, Suche starten. Kein Zwischenspiel: das Band wird im Effekt
      angerissen und schwingt sofort aus. Bei „Bewegung reduzieren" setzt der
      Effekt die Schwingung selbst auf null (gerades Band).
    */
    stopThread();
    onSearchRef.current(from, to, searchMeta());
  };

  const tap = (id: string) => {    const now = performance.now();
    const last = lastTapRef.current;
    lastTapRef.current = { id, at: now };
    setLocked(null);
    if (pickedFrom == null) {
      setPickedFrom(id);
      return;
    }
    if (pickedFrom === id) {
      /*
        Zweiter Tipp auf denselben Kreis (Doppeltipp): Abfahrten von dort
        anzeigen statt die Auswahl nur aufzuheben (Wunsch 17.12.).
      */
      if (last && last.id === id && now - last.at < DOUBLE_TAP_MS) {
        const stop = resolve(id);
        lastTapRef.current = null;
        setPickedFrom(null);
        stopThread();
        if (stop) onDeparturesRef.current?.(stop, searchMeta());
        return;
      }
      setPickedFrom(null);
      return;
    }
    finalize(pickedFrom, id);
  };

  const toPct = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 50, y: 50 };
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    };
  };

  const hitTest = (clientX: number, clientY: number): string | null => {
    const el = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
    // Lupe und Plus sind eigene Ziele: dort beginnt jeweils die Suche.
    if (el?.closest("[data-search]")) return SEARCH_ID;
    if (el?.closest("[data-add]")) return ADD_ID;
    return el?.closest("[data-ring-id]")?.getAttribute("data-ring-id") ?? null;
  };

  const onDown = (event: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0) return;
    /*
      Der markierte Kreis selbst: der Tipp hebt das Entfernen wieder auf
      (statt eine Auswahl zu starten).
    */
    if (removingId === id) {
      setRemovingId(null);
      tapHandledRef.current = true;
      return;
    }
    movedRef.current = false;
    seedUntilRef.current = performance.now() + 120;
    tapHandledRef.current = false;
    fromRef.current = id;
    startRef.current = { x: event.clientX, y: event.clientY };
    const point = toPct(event.clientX, event.clientY);
    setLocked(null);
    closePicker();
    /*
      Ein markierter Kreis (Minus sichtbar) wird angetippt: das hebt die
      Markierung auf (siehe auch den „daneben"-Effekt weiter unten, der bei
      einem Tipp irgendwo anders dasselbe tut).
    */
    setDrag({ fromId: id, x: point.x, y: point.y, targetId: null });
    const a = positionOf(id);
    if (a) startThread(a.x, a.y, point.x, point.y);
    /*
      Langer Druck (ohne Ziehen): den Kreis zum Entfernen markieren. Der
      Faden wird dabei verworfen, der folgende Klick waehlt nichts aus.
    */
    window.clearTimeout(pressTimerRef.current);
    pressTimerRef.current = window.setTimeout(() => {
      if (movedRef.current) return;
      setRemovingId(id);
      setDrag(null);
      stopThread();
      fromRef.current = null;
      startRef.current = null;
      tapHandledRef.current = true;
    }, LONG_PRESS_MS);
  };

  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!fromRef.current || !startRef.current) return;
    const dx = event.clientX - startRef.current.x;
    const dy = event.clientY - startRef.current.y;
    if (!movedRef.current && Math.hypot(dx, dy) > 6) {
      movedRef.current = true;
      // Jetzt ist es eine Zieh-Geste: kein Entfernen, Pointer an die Buehne binden.
      window.clearTimeout(pressTimerRef.current);
      stageRef.current?.setPointerCapture?.(event.pointerId);
    }
    const point = toPct(event.clientX, event.clientY);
    /*
      Den eigenen Kreis nicht als Ziel zaehlen: sonst haengt der Faden an
      dessen Mitte, solange der Finger auf dem Label des Startkreises liegt —
      er erschien dadurch erst spaeter (gemeldet 16.12.).
    */
    const hit = hitTest(event.clientX, event.clientY);
    const targetId = hit === fromRef.current ? null : hit;
    setDrag((current) => {
      if (!current) return current;
      let next = targetId;
      /*
        Hysterese an der Kugelkante: `elementFromPoint` springt dort zwischen
        Kreis und Buehne, dadurch flackerte das blaue Ziel kurz auf
        (gemeldet 18.12.). Solange der Finger knapp ausserhalb des aktuellen
        Ziels bleibt, bleibt es ausgewaehlt.
      */
      if (!next && current.targetId) {
        const rect = stageRef.current?.getBoundingClientRect();
        const center = positionOf(current.targetId);
        if (rect && center) {
          const cx = rect.left + (center.x / 100) * rect.width;
          const cy = rect.top + (center.y / 100) * rect.height;
          const radius = (rowSmall ? 20 : 24) + 8;
          if (Math.hypot(event.clientX - cx, event.clientY - cy) <= radius) {
            next = current.targetId;
          }
        }
      }
      return { ...current, x: point.x, y: point.y, targetId: next };
    });
    const targetCenter = targetId ? positionOf(targetId) : null;
    const tx = targetCenter?.x ?? point.x;
    const ty = targetCenter?.y ?? point.y;
    /*
      Die ersten ~120 ms folgt der Faden dem Finger direkt. Sonst laeuft er
      beim Losziehen hinter der Kugel her und ist erst nach ein paar
      Zentimetern zu sehen (gemeldet 16.12.).
    */
    if (performance.now() < seedUntilRef.current) snapThread(tx, ty);
    else aimThread(tx, ty);
  };

  const onUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    window.clearTimeout(pressTimerRef.current);
    const source = fromRef.current;
    if (!source) return;
    const moved = movedRef.current;
    if (moved) stageRef.current?.releasePointerCapture?.(event.pointerId);
    fromRef.current = null;
    startRef.current = null;

    if (!moved) {
      setDrag(null);
      stopThread();
      tapHandledRef.current = true;
      tap(source);
      return;
    }

    const targetId = hitTest(event.clientX, event.clientY);
    if (targetId === HERE_ID && !here) {
      // Mitte noch unbekannt: orten, keine Verbindung erfinden.
      setDrag(null);
      stopThread();
      onLocateHereRef.current?.();
      return;
    }
    if (targetId === ADD_ID || targetId === SEARCH_ID) {
      /*
        Auf einer Aktionskugel losgelassen: Suchfeld aufgehen lassen, Start
        bleibt gemerkt. Lupe legt die Auswahl temporär, Plus als Favorit an.
      */
      setDrag(null);
      stopThread();
      openPicker(targetId === SEARCH_ID ? "search" : "favorite", source);
      return;
    }
    if (!targetId || targetId === source) {
      setDrag(null);
      stopThread();
      return;
    }
    finalize(source, targetId);
  };

  /** Suchfeld oeffnen und den schon gewaehlten Start merken. */
  function openPicker(mode: PickerMode, sourceId: string | null) {
    setPickerSourceId(sourceId);
    setPicker(mode);
  }

  /** Suchfeld schliessen (Tipp daneben oder erneut auf die Aktionskugel). */
  function closePicker() {
    setPicker(null);
    setPickerSourceId(null);
  }

  /**
   * Halt aus dem Plus-Dropdown uebernehmen: als Favorit merken und die Auswahl
   * schliessen. Kam der Aufruf vom Ziehen auf das Plus, wird der Halt gleich
   * als Ziel gesucht (Wunsch 17.12.).
   */
  const addFavorite = (stop: Stop) => {
    const schonFavorit = favorites.some((entry) => entry.id === stop.id);
    if (!schonFavorit && favorites.length < MAX_FAVORITES) {
      setFavorites(storage.toggleFavorite(stop));
    }
    const source = pickerSourceId ? resolve(pickerSourceId) : null;
    closePicker();
    if (source && source.id !== stop.id) onSearchRef.current(source, stop, searchMeta());
  };

  /**
   * Halt aus dem Lupe-Dropdown: temporaer als Kugel anlegen (kein Favorit) und
   * — wenn schon ein Start gewaehlt war — sofort dorthin suchen.
   */
  const adoptSearchStop = (stop: Stop) => {
    const bekannt =
      stop.id === here?.id ||
      favorites.some((entry) => entry.id === stop.id) ||
      nodes.some((node) => node.id === stop.id);
    if (!bekannt) setTempStop(stop);
    const source = pickerSourceId ? resolve(pickerSourceId) : null;
    closePicker();
    if (!source || source.id === stop.id) return;
    /*
      Direkt suchen statt ueber `finalize`: die neue Temp-Kugel steht erst nach
      dem naechsten Render in `nodes`, `resolve` faende sie noch nicht.
    */
    setPickedFrom(null);
    setDrag(null);
    setRemovingId(null);
    setLocked({ fromId: source.id, toId: stop.id });
    stopThread();
    onSearchRef.current(source, stop, searchMeta());
  };

  /** Auswahl aus dem Suchfeld je nach Modus: Favorit oder Temp-Kugel. */
  const pickStop = (stop: Stop) => {
    if (picker === "favorite") addFavorite(stop);
    else adoptSearchStop(stop);
  };

  /*
    Suchfeld offen: ein Tipp irgendwo daneben schliesst es wieder (Wunsch
    17.12.). Ausgenommen sind das Feld selbst samt Vorschlagsliste (beides
    liegt im Panel) und die beiden Aktionskugeln, die das Feld umschalten —
    sonst schloesse der erste Tipp es und der zweite oeffnete es gleich wieder.
  */
  useEffect(() => {
    if (!picker) return;
    const daneben = (event: PointerEvent) => {
      const ziel = event.target as HTMLElement | null;
      if (!ziel) return;
      if (pickerPanelRef.current?.contains(ziel)) return;
      if (ziel.closest("[data-add], [data-search]")) return;
      closePicker();
    };
    document.addEventListener("pointerdown", daneben);
    return () => document.removeEventListener("pointerdown", daneben);
  }, [picker]);

  /**
   * Favorit entfernen (Minus am markierten Kreis). Die Temp-Kugel der Lupe
   * verschwindet nur aus dem State — sie liegt nie im Favoritenspeicher.
   */
  const removeNode = (stop: Stop) => {
    if (tempStop?.id === stop.id) setTempStop(null);
    else setFavorites(storage.toggleFavorite(stop));
    setRemovingId(null);
  };

  /*
    Loesch-Markierung: ein Tipp irgendwo DANEBEN hebt sie wieder auf — wer es
    sich anders ueberlegt oder daneben tippt, soll nicht versehentlich im
    Loeschmodus bleiben (Wunsch 20.12.). Der markierte Kreis selbst samt
    Minus-Knopf ist ausgenommen; dort entscheidet der Tipp (Minus loescht,
    Kreis hebt auf). Nicht abgefangen wird das Ereignis: der getroffene Kreis
    oder Kartenpunkt verhaelt sich wie sonst.
  */
  useEffect(() => {
    if (!removingId) return;
    const daneben = (event: PointerEvent) => {
      const ziel = event.target as HTMLElement | null;
      if (!ziel) return;
      const knoten = ziel.closest("[data-ring-id]");
      if (knoten?.getAttribute("data-ring-id") === removingId) return;
      setRemovingId(null);
    };
    document.addEventListener("pointerdown", daneben);
    return () => document.removeEventListener("pointerdown", daneben);
  }, [removingId]);

  /** Klick ohne vorangegangene Pointer-Geste (Tastatur, Screenreader). */
  const onTapClick = (id: string) => {
    if (tapHandledRef.current) {
      tapHandledRef.current = false;
      return;
    }
    tap(id);
  };

  /*
    Zugeklappt (waehrend eine Suche angezeigt wird) bleiben die Kreise
    sichtbar: sie stehen dann nebeneinander in einer Zeile und wandern beim
    Aufklappen zurueck in den Ring (Wunsch 16.12.). Tippen auf die Zeile
    klappt wieder auf.
  */
  /*
    Kette der angezeigten Suche: zugeklappt bleiben Start und Ziel eingekreist
    und mit einem leicht durchhaengenden Faden verbunden (Wunsch 17.12.).
    Waehrend einer neuen Auswahl (Tippen, Ziehen) hat der
    animierte Faden Vorrang.
  */
  const chainGeometry = (() => {
    /*
      Auch im offenen Ring: Start und Ziel der angezeigten Suche bleiben
      markiert und mit dem durchhaengenden Faden verbunden — mobil wie am
      Desktop (Wunsch 17.12.).
    */
    if (drag || pickedFrom) return null;
    if (!fromId || !toId || fromId === toId) return null;
    const a = positionOf(fromId);
    const b = positionOf(toId);
    if (!a || !b) return null;
    /*
      Mittelpunkt zu Mittelpunkt: das Band startet in der Mitte der Kugel
      (Wunsch 17.12.) und liegt unter den umrandeten Kreisen, sodass nur der
      gerade Abschnitt dazwischen sichtbar wird. Im Browser uebernimmt die
      Schwingungs-Physik darunter; ohne Messung und bei reduzierter Bewegung
      steht sofort das starre, gespannte Band.
    */
    return { a, b, d: `M ${a.x} ${a.y} L ${b.x} ${b.y}` };
  })();

  const chainPath = chainGeometry?.d ?? null;

  /*
    Neue Wahl laeuft (Kreis angetippt, gezogen oder der Faden rastet ein):
    die Marken der ALTEN Suche gelten nicht mehr. Vorher blieben Start und
    Ziel der letzten Suche eingekreist bzw. blau, waehrend man schon neu
    waehlte (gemeldet 18.12.).
  */
  const waehltNeu = pickedFrom !== null || drag !== null;
  const markFrom = waehltNeu ? null : fromId;
  const markTo = waehltNeu ? null : toId;
  const hereActive = pickedFrom === HERE_ID;
  /*
    Start und Ziel der angezeigten Suche bleiben hervorgehoben, sobald sie
    gewaehlt sind (`locked`) — so laeuft der Faden (z-[25]) nicht ueber ihnen,
    und der Kreis, an dem man gerade zielt, steht ebenfalls vorn.
  */
  const hereSource = drag?.fromId === HERE_ID || locked?.fromId === HERE_ID;
  const hereTargeting = drag?.targetId === HERE_ID;
  const hereSnapped = locked?.toId === HERE_ID;
  /*
    Steht eine angezeigte Suche am Ring (die Kette haengt)? Dann treten alle
    Kreise zurueck, die nicht zu ihr gehoeren — wie die Haltestellen auf der
    Karte, sobald eine Route gezeigt wird. Waehrend einer neuen Auswahl
    (Tippen, Ziehen) ist die Kette weg, damit auch das
    Zuruecktreten: alles ist wieder normal (Wunsch 17.12.).
  */
  const chainActive = chainPath !== null;
  chainEndpointsRef.current = chainGeometry
    ? { a: chainGeometry.a, b: chainGeometry.b }
    : null;
  /*
    Schluessel fuer den Physik-Effekt: Endpunkte und Buehnenform. Solange er
    gleich bleibt, laeuft dasselbe Seil weiter; aendert sich das Layout
    (auf-/zuklappen, Schriftgroesse), wird es neu gespannt.
  */
  const chainKey =
    chainGeometry && chainEndpointsRef.current
      ? [
          chainGeometry.a.x,
          chainGeometry.a.y,
          chainGeometry.b.x,
          chainGeometry.b.y,
          stageSize,
          compact ? 1 : 0,
          horizontal ? 1 : 0,
          remPx,
          rowSmall ? 1 : 0,
        ]
          .map((value) => (typeof value === "number" ? value.toFixed(3) : value))
          .join("|")
      : null;

  /*
    `useIsoLayoutEffect`, nicht `useEffect`: der Effekt malt den Pfad SOFORT
    (vor dem Paint). Mit `useEffect` war fuer einen Frame der gerade Pfad zu
    sehen, den React als `d` setzt — genau das „erst eine gerade Linie, dann
    die Schwingung" (gemeldet 21.12.).
  */
  useIsoLayoutEffect(() => {
    if (!chainKey) return;
    const endpoints = chainEndpointsRef.current;
    const stage = stageRef.current;
    const line = chainLineRef.current;
    const halo = chainHaloRef.current;
    if (!endpoints || !stage || !line || !halo) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    // Ohne gemessene Buehne (z. B. jsdom) bleibt der statische Pfad stehen.
    if (width <= 0 || height <= 0) return;
    if (prefersReducedMotion()) {
      pluckRef.current = false;
      return;
    }
    const toPx = (point: Vec2) => ({
      x: (point.x / 100) * width,
      y: (point.y / 100) * height,
    });
    const a = toPx(endpoints.a);
    const b = toPx(endpoints.b);
    /*
      Beim Erscheinen anreissen: die Verbindung schwingt kurz nach (wie eine
      angerissene Saite) und bleibt danach gerade stehen — gleich, ob per Tipp
      gewaehlt oder per Ziehen verbunden.
    */
    const shouldPluck = pluckRef.current;
    const band = createBand(a.x, a.y, b.x, b.y, {
      amplitude: shouldPluck ? undefined : 0,
    });
    const paint = (d: string) => {
      line.setAttribute("d", d);
      halo.setAttribute("d", d);
    };
    if (!shouldPluck) {
      paint(straightBandPath(a.x, a.y, b.x, b.y, width, height));
      return;
    }

    // Start in der Ruhelage; die ersten Frames schwingen bereits aus.
    paint(bandPath(band, width, height));
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.max(0.001, (now - last) / 1000);
      last = now;
      const schwingt = stepBand(band, dt);
      paint(bandPath(band, width, height));
      if (schwingt) {
        raf = scheduleFrame(frame);
        return;
      }
      // Ausgeschwungen: ab jetzt steht das starre, gerade Band.
      pluckRef.current = false;
      paint(straightBandPath(a.x, a.y, b.x, b.y, width, height));
    };
    raf = scheduleFrame(frame);

    return () => cancelFrame(raf);
  }, [chainKey]);
  const hereDimmed = chainActive && !isHere(markFrom) && !isHere(markTo);
  const hereHervorgehoben =
    hereActive || hereSource || hereTargeting || hereSnapped || isHere(markFrom) || isHere(markTo);
  /*
    Zwei Lagen fuer den Faden:
    - Kette einer angezeigten Suche: hinter Kreisen und Beschriftungen
      (`z-10`), sonst liefe sie quer ueber fremde Namen (Wunsch 18.12.).
    - Waehrend des Zielens: VOR den normalen Kugeln (`z-[25]`), aber unter
      den markierten Start-/Zielkreisen (`z-[26]`). Hinter den Kugeln war der
      Faden beim Zielen kaum zu sehen (gemeldet 18.12.).
  */
  const fadenVorne = drag !== null || pickedFrom !== null;
  /**
   * Info-Popover offen: der Rest des Panels tritt geblurrt zurueck
   * (Wunsch 18.12./19.12.).
   *
   * Die Suche (Lupe/Plus) blurrt dagegen die GANZE Seite ueber ein eigenes
   * Overlay (`ring-picker-backdrop`, Wunsch 21.12.) — das Panel wird dann
   * nicht zusaetzlich lokal geblurrt.
   */
  const restGeblurrt = cn(
    "transition-[filter,opacity] duration-[var(--motion-base)] ease-[var(--ease-out)]",
    infoOpen && "blur-[3px] opacity-50",
  );

  return (
    <div className="relative z-40 flex w-full justify-start md:static md:z-auto">
      <div
        data-search-card=""
        data-testid="ring-search"
        role="region"
        aria-label={t("ring.title")}
        className={cn(
          "relative w-full",
          /*
            Keine feste Mindesthoehe: die Schnellwahl nimmt nur die Hoehe ein,
            die Ring und Bedienknopfe brauchen. Die frueheren 23 rem liessen
            besonders bei wenigen Kreisen eine grosse leere Flaeche stehen.
          */
          compact ? "px-2 py-1.5" : "p-2",
        )}
        data-compact={compact ? "1" : ""}
        data-small={rowSmall ? "1" : ""}
        data-picked={pickedFrom ?? ""}
        data-locked={locked ? "1" : ""}
        onDoubleClick={wechsleBeiDoppelklick}
        onClick={(event) => {
          /*
            Zugeklappt klappt ein Tipp auf die freie Flaeche wieder auf. Auf
            Kreisen, dem Plus oder dem Dropdown nicht — die haben ihre eigene
            Aufgabe.
          */
          if (!compact) return;
          const ziel = event.target as HTMLElement | null;
          if (ziel?.closest("[data-ring-id], [data-add], [data-search], [data-testid='ring-picker-menu']")) {
            return;
          }
          onExpand();
        }}
      >
        {/*
          Zugeklappt klappt ein Tipp auf die freie Flaeche wieder auf — der
          Pfeil rechts entfaellt (Wunsch 17.12.). Fuer Tastatur und
          Screenreader bleibt ein unsichtbarer Knopf, der erst beim Fokus
          sichtbar wird.
        */}
        {compact ? (
          <button
            type="button"
            onClick={onExpand}
            aria-label={t("ring.open")}
            aria-expanded={false}
            className="sr-only focus:not-sr-only focus:absolute focus:bottom-1 focus:left-1 focus:z-40 focus:rounded-[var(--radius-field)] focus:bg-[var(--surface)] focus:px-2 focus:py-1 focus:text-sm focus:text-[var(--ink)] focus:shadow-[var(--shadow-panel)]"
          >
            {t("ring.open")}
          </button>
        ) : null}

        {/*
          Info-Knopf oben rechts: erklaert kurz, wie die Schnellwahl
          funktioniert (Wunsch 17.12.). Vorher stand der Hinweis als Zeile
          unter dem Ring und kostete Hoehe.
        */}
        {compact || picker ? null : (
          <div data-ring-info="" className="absolute right-1.5 top-1.5 z-30">
            <button
              type="button"
              aria-expanded={infoOpen}
              aria-controls="ring-info"
              aria-label={t("ring.info")}
              title={t("ring.info")}
              onClick={() => setInfoOpen((offen) => !offen)}
              className={cn(
                "grid size-8 place-items-center rounded-full text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--canvas)]",
                infoOpen && "bg-[var(--brand-soft)] text-[var(--brand-strong)]",
              )}
            >
              <Icon name="info" size={17} />
            </button>
            {infoOpen ? (
              <div
                ref={infoRef}
                id="ring-info"
                role="note"
                /* Schmaler als zuvor (w-64): das Popover ist eine kurze
                   Bedienhilfe, kein Lesetext (Wunsch 19.12.). */
                className="absolute right-0 top-9 w-52 max-w-[calc(100vw-2rem)] rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] p-2.5 text-xs leading-relaxed shadow-[var(--shadow-panel)]"
              >
                {/* Titel + kurze Zeilen; der Fliesstext bleibt ohne
                    Fettschrift (Wunsch 17.12.). */}
                <p className="mb-1 font-semibold text-[var(--ink)]">{t("ring.title")}</p>
                <p className="text-[var(--ink-muted)]">{t("ring.infoConnect")}</p>
                <p className="mt-0.5 text-[var(--ink-muted)]">{t("ring.infoDepartures")}</p>
                <p className="mt-0.5 text-[var(--ink-muted)]">{t("ring.infoSearch")}</p>
                <p className="mt-0.5 text-[var(--ink-muted)]">{t("ring.infoFavorites")}</p>
                <p className="mt-0.5 text-[var(--ink-muted)]">{t("ring.infoStar")}</p>
                <p className="mt-0.5 text-[var(--ink-muted)]">{t("ring.infoLongPress")}</p>
              </div>
            ) : null}
          </div>
        )}

        {/*
          Suchfeld (Lupe oder Plus) offen: die GANZE Seite tritt weichgezeichnet
          zurueck (Wunsch 21.12.), nicht nur das Panel.

          Das Overlay liegt ueber Karte, Blaettern und Ring, aber UNTER dem
          Suchfeld (`z-[45]`) und unter der Kopfzeile (die als eigener
          Stacking-Kontext ueber der Such-Ebene steht und darum scharf bleibt).
          `fixed inset-0` deckt den ganzen Bildschirm; `backdrop-blur` zeichnet
          alles dahinter unscharf. Tippen daneben faengt das Overlay ab und der
          bestehende „daneben"-Handler schliesst die Suche.
        */}
        {picker ? (
          <div
            data-testid="ring-picker-backdrop"
            aria-hidden="true"
            className="fixed inset-0 z-40 backdrop-blur-[3px]"
          />
        ) : null}

        {picker ? (
          /*
            Suchfeld OBEN IM Panel, oeffnet nach unten und darf den Ring
            ueberdecken (Wunsch 18.12.): Die Karte bleibt an ihrem Platz,
            statt nach oben ueber sich hinauszuwachsen. Das Feld sitzt
            buendig im Innenabstand (p-2) der Karte, nutzt dasselbe CSS-Layout
            wie die Felder der Suchmaske (`bare`) und deckt den Ring mit der
            Panel-Flaeche ab; Vorschlaege klappen darunter auf. Halte,
            Adressen, Strassen und POIs lassen sich per Stern als Favorit
            merken. Die Lupe legt die Auswahl nur temporaer an, das Plus
            speichert sie (Wunsch 21.12.).

            `z-[45]`: ueber dem Blur-Overlay (`z-40`), damit das Feld samt
            Vorschlaegen scharf bleibt.
          */
          <div
            ref={pickerPanelRef}
            data-ring-picker-panel=""
            data-picker={picker}
            data-testid="ring-picker-menu"
            className="absolute inset-x-2 top-2 z-[45] rounded-[10px] bg-[var(--surface)]"
          >
            <StopCombobox
              label={t("ring.searchField")}
              name="ring-picker"
              placeholder={t("ring.searchField")}
              value={null}
              onChange={(stop) => {
                if (stop) pickStop(stop);
              }}
              recentStops={[]}
              onFavoriteToggle={() => setFavorites(storage.favorites())}
              bare
            />
          </div>
        ) : null}

        <div
          ref={stageRef}
          data-blurred={infoOpen ? "1" : undefined}
          data-layout={layoutReady ? "ready" : undefined}
          className={cn(
            "ring-stage relative mx-auto aspect-square w-full max-w-[380px] touch-none select-none",
            infoOpen && "blur-[3px] opacity-50",
          )}
          /*
            Hoehe ab dem ersten Frame fest: aufgeklappt die Zielhoehe in rem,
            damit der Wechsel von der Maske nicht erst nach der Messung die
            Unterkante des Panels verschiebt.
          */
          style={{
            height: compact
              ? ROW_STAGE_HEIGHT_CSS
              : horizontal
                ? `${HORIZONTAL_STAGE_HEIGHT_REM}rem`
                : stageSize > 0 && ringHeight > 0
                  ? ringHeight
                  : `${EXPANDED_STAGE_HEIGHT_REM}rem`,
          }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {/* Mitte: eigener Standort. Ohne Ort bleibt sie aus. */}
          <div
            data-ring-id={HERE_ID}
            data-dim={hereDimmed ? "1" : undefined}
            data-selected={hereHervorgehoben ? "1" : undefined}
            data-goal={isHere(markTo) || hereTargeting || hereSnapped ? "1" : undefined}
            className={cn(
              "ring-node absolute",
              hereDimmed ? DIM_NODE : hereHervorgehoben ? "z-[26]" : "z-20",
            )}
            style={{
              left: `${positionOf(HERE_ID)?.x ?? RING_CENTER.x}%`,
              top: `${positionOf(HERE_ID)?.y ?? RING_CENTER.y}%`,
            }}
          >
            <button
              type="button"
              aria-label={here ? t("ring.here") : t("ring.locateHere")}
              title={here ? t("ring.here") : t("ring.locateHere")}
              onPointerDown={(event) => {
                // Ohne Standort keine Zieh-Geste: erst orten.
                if (!here) return;
                onDown(event, HERE_ID);
              }}
              onClick={() => {
                if (!here) {
                  onLocateHereRef.current?.();
                  return;
                }
                onTapClick(HERE_ID);
              }}
              className={cn(
                NODE_BUTTON,
                "disabled:opacity-40",
                rowSmall ? "size-10" : "size-12",
                // Eigener Standort hell; als Ziel (auch beim Ziehen) blau.
                isHere(markTo) || hereTargeting || hereSnapped
                  ? hereHervorgehoben
                    ? NODE_GOAL_HIGHLIGHT
                    : NODE_GOAL
                  : hereHervorgehoben
                    ? NODE_HIGHLIGHT
                    : NODE_IDLE,
                !here && "opacity-60",
              )}
            >
              <Icon name="locate-fixed" size={rowSmall ? 16 : 20} />
            </button>
            <span
              className="ring-label absolute left-0 top-7 w-28 -translate-x-1/2 text-center text-xs font-semibold leading-tight text-[var(--ink)]"
              style={compact ? { width: laneWidth } : horizontal ? { width: hRow.lane } : undefined}
            >
              {t("ring.hereLabel")}
            </span>
          </div>

          {/*
            Lupe: oeffnet dasselbe Suchfeld wie das Plus. Auswahl wird nur
            temporaer als Kugel angelegt und gleich als Ziel verwendet. Sie
            steht auch zugeklappt und bei fuenf Favoriten (Wunsch 21.12.).
          */}
          <div
            data-search=""
            className="ring-node absolute"
            style={{ left: `${searchPoint.x}%`, top: `${searchPoint.y}%` }}
          >
            <button
              type="button"
              aria-label={t("ring.search")}
              title={t("ring.search")}
              aria-expanded={picker === "search"}
              onClick={() => {
                if (picker === "search") closePicker();
                else openPicker("search", pickedFrom);
              }}
              className={cn(
                "absolute left-0 top-0 z-20 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-dashed shadow-[var(--shadow-panel)] transition-[width,height,border-color,color,background-color] duration-[var(--motion-base)] ease-[var(--ease-out)]",
                rowSmall ? "size-10" : "size-12",
                /*
                  Zielen auf die Lupe: derselbe Ziel-Look wie bei den Halten
                  (`NODE_GOAL_HIGHLIGHT` — gefuelltes Blau mit weichem Ring).
                  Ruhe-, Offen- und Ziel-Zustand schliessen sich aus; `cn`
                  loest keine Tailwind-Konflikte auf (gemeldet 21.12.).
                */
                drag?.targetId === SEARCH_ID
                  ? NODE_GOAL_HIGHLIGHT
                  : picker === "search"
                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                    : "bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]",
              )}
            >
              <Icon name="search" size={compact ? 16 : 20} />
            </button>
            {/* Beschriftung wie bei den Halten (Wunsch 17.12.). */}
            <span
              className="ring-label absolute left-0 top-7 w-24 -translate-x-1/2 text-center text-xs font-semibold text-[var(--ink-muted)]"
              style={compact ? { width: laneWidth } : horizontal ? { width: hRow.lane } : undefined}
            >
              {t("ring.searchLabel")}
            </span>
          </div>

          {canAdd ? (
            <div
              data-add=""
              className="ring-node absolute"
              style={{ left: `${addPoint.x}%`, top: `${addPoint.y}%` }}
            >
              {/*
                Plus („Neuer Favorit") nur aufgeklappt und solange ein Platz
                frei ist: Auswahl im Dropdown speichert den Favoriten wie
                bisher (Wunsch 17.12./21.12.).
              */}
              <button
                type="button"
                aria-label={t("ring.add")}
                title={t("ring.add")}
                aria-expanded={picker === "favorite"}
                onClick={() => {
                  if (picker === "favorite") closePicker();
                  else openPicker("favorite", null);
                }}
                className={cn(
                  "absolute left-0 top-0 z-20 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-dashed shadow-[var(--shadow-panel)] transition-[width,height,border-color,color,background-color] duration-[var(--motion-base)] ease-[var(--ease-out)]",
                  rowSmall ? "size-10" : "size-12",
                  /*
                    Zielen auf das Plus: derselbe Ziel-Look wie bei den Halten
                    (`NODE_GOAL_HIGHLIGHT` — gefuelltes Blau mit weichem Ring).

                    Wichtig: Grund-, Rand- und Textfarbe stehen NUR im Ruhe- bzw.
                    Offen-Zustand. `cn` fuegt nur zusammen und loest keine
                    Tailwind-Konflikte auf — standen `bg-[var(--surface)]` und
                    `bg-[var(--brand)]` gleichzeitig da, entschied die
                    CSS-Reihenfolge, `surface` gewann, und das Plus blieb weiss
                    (gemeldet 21.12.).
                  */
                  drag?.targetId === ADD_ID
                    ? NODE_GOAL_HIGHLIGHT
                    : picker === "favorite"
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                      : "bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]",
                )}
              >
                <Icon name="plus" size={compact ? 16 : 20} />
              </button>
              {/* Beschriftung wie bei den Halten (Wunsch 17.12.). */}
              <span
                className="ring-label absolute left-0 top-7 w-24 -translate-x-1/2 text-center text-xs font-semibold text-[var(--ink-muted)]"
                style={compact ? { width: laneWidth } : horizontal ? { width: hRow.lane } : undefined}
              >
                {t("ring.addLabel")}
              </span>
            </div>
          ) : null}

          {nodes.map((stop, index) => (
            <RingNode
              key={stop.id}
              stop={stop}
              x={nodePoint(index).x}
              y={nodePoint(index).y}
              labelWidth={compact ? laneWidth : horizontal ? hRow.lane : undefined}
              small={rowSmall}
              compact={compact}
              selected={stop.id === markFrom || stop.id === markTo}
              goal={stop.id === markTo}
              /* Nicht Teil der angezeigten Suche → hinter den Faden. */
              dimmed={
                chainActive &&
                stop.id !== fromId &&
                stop.id !== toId &&
                removingId !== stop.id
              }
              removing={removingId === stop.id}
              onRemove={() => removeNode(stop)}
              active={pickedFrom === stop.id}
              source={drag?.fromId === stop.id || locked?.fromId === stop.id}
              targeting={drag?.targetId === stop.id && drag?.fromId !== stop.id}
              snapped={locked?.toId === stop.id}
              onDown={onDown}
              onTap={onTapClick}
            />
          ))}

          {/*
            Faden: beim Zielen vor den normalen Kreisen (z-[25]), sonst hinter
            ihnen (z-10) — in beiden Faellen unter den markierten Kreisen
            (z-[26]).
          */}
          <svg
            className={cn(
              "pointer-events-none absolute inset-0 h-full w-full",
              fadenVorne ? "z-[25]" : "z-10",
            )}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path ref={haloRef} className="ring-halo" />
            <path ref={pathRef} className="ring-line" />
            {/* Kette der angezeigten Suche — derselbe Faden, jetzt vorn. */}
            {chainPath ? (
              <>
                <path ref={chainHaloRef} className="ring-halo" d={chainPath} />
                <path
                  ref={chainLineRef}
                  className="ring-line"
                  data-chain="1"
                  d={chainPath}
                />
              </>
            ) : null}
          </svg>
        </div>


        {compact ? null : (
          <>
            {!here && locationError ? (
              <p
                role="status"
                aria-live="polite"
                className={cn("mt-1 text-center text-xs text-[var(--cancel)]", restGeblurrt)}
              >
                {t("search.locationFailed")}
              </p>
            ) : null}

            {/*
              Dieselbe Leiste wie in der Maske: Verkehrsmittel, Uhrzeit (inline)
              und Filter (inline). Ohne Trennlinie: die Maske hat dort auch
              keine, und der Abstand reicht als Absatz (Wunsch 17.12.).
            */}
            <div
              className={cn("mt-3 flex flex-nowrap items-center gap-1", restGeblurrt)}
              data-blurred={infoOpen ? "1" : undefined}
            >
              <ModeButtons
                modes={modes}
                onChange={(next) => {
                  setModes(next);
                  // Wie in der Maske: Filter aendern heisst neu suchen.
                  onOptionsChange?.({ ...searchMeta(), options: { ...filters, modes: next } });
                  trayZuklappen();
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const next = !showWhen;
                  setShowWhen(next);
                  if (next) setShowFilters(false);
                }}
                aria-expanded={showWhen}
                className={cn(
                  "ml-auto flex h-11 min-w-0 shrink items-center gap-1 rounded-[var(--radius-pill)] px-1.5 text-sm transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] md:h-9",
                  time
                    ? "bg-[var(--brand-soft)] font-medium text-[var(--brand-strong)]"
                    : "border border-[var(--line)] text-[var(--ink-muted)]",
                )}
              >
                <Icon name="clock" size={16} className="shrink-0" />
                <span className="truncate">{manualTime ? time : t("search.now")}</span>
                <span className="sr-only">{t("search.chooseTime")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !showFilters;
                  setShowFilters(next);
                  if (next) setShowWhen(false);
                }}
                aria-expanded={showFilters}
                aria-label={
                  activeFilterCount({ ...filters, modes })
                    ? `${t("search.filter")}, ${activeFilterCount({ ...filters, modes })}`
                    : t("search.filter")
                }
                /* Gleiche Groesse wie in der Maske (Wunsch 17.12.). */
                className="relative grid size-11 shrink-0 md:size-9 place-items-center rounded-[var(--radius-pill)] border border-[var(--line)] text-[var(--ink-muted)]"
              >
                <Icon name="filter" size={16} />
                {activeFilterCount({ ...filters, modes }) ? (
                  <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-[var(--brand)] px-1 text-xs font-bold leading-4 text-[var(--on-line)] tabular">
                    {activeFilterCount({ ...filters, modes })}
                  </span>
                ) : null}
              </button>
            </div>

            {showWhen ? (
              <div className={cn("mt-2 flex flex-col gap-2 rounded-[var(--radius-field)] bg-[var(--canvas)] p-2", restGeblurrt)}>
                <div className="flex gap-2">
                  <input
                    type="date"
                    name="ring-date"
                    aria-label={t("search.date")}
                    value={date}
                    onChange={(event) => {
                      setDate(event.target.value);
                      setManualDate(true);
                      trayZuklappen();
                    }}
                    className="h-9 min-w-0 flex-1 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
                  />
                  <input
                    type="time"
                    name="ring-time"
                    aria-label={arrival ? t("search.arrivalTime") : t("search.departureTime")}
                    value={time}
                    onChange={(event) => {
                      setTime(event.target.value);
                      setManualTime(true);
                      trayZuklappen();
                    }}
                    className="h-9 w-24 shrink-0 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setManualDate(false);
                      setManualTime(false);
                    }}
                    aria-label={t("search.resetNow")}
                    title={t("search.resetNow")}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-field)] border border-[var(--line)] text-[var(--ink-muted)] hover:bg-[var(--surface)]"
                  >
                    <Icon name="rotate-ccw" size={15} />
                  </button>
                </div>
                <div className="flex gap-1" role="group" aria-label={t("search.depArrAria")}>
                  <button
                    type="button"
                    onClick={() => {
                      setArrival(false);
                      trayZuklappen();
                    }}
                    aria-pressed={!arrival}
                    className={
                      !arrival
                        ? "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-2 text-sm font-semibold text-[var(--brand-strong)]"
                        : "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--line)] px-2 text-sm text-[var(--ink-muted)]"
                    }
                  >
                    {t("search.departure")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setArrival(true);
                      trayZuklappen();
                    }}
                    aria-pressed={arrival}
                    className={
                      arrival
                        ? "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-2 text-sm font-semibold text-[var(--brand-strong)]"
                        : "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--line)] px-2 text-sm text-[var(--ink-muted)]"
                    }
                  >
                    {t("search.arrival")}
                  </button>
                </div>
              </div>
            ) : null}

            {showFilters ? (
              /*
                Gleiches Scroll-Verhalten wie in der Suchmaske (Wunsch
                18.12.): auf kleinen Bildschirmen 25vh, am Desktop 240px,
                damit der Block auch bei offenem Ring/Ringkarte im sichtbaren
                Bereich bleibt und in sich scrollt.
              */
              <div className={cn("mt-2 max-h-[25vh] overflow-y-auto overscroll-contain rounded-[var(--radius-field)] bg-[var(--canvas)] p-2.5 md:max-h-[240px]", restGeblurrt)}>
                <FilterControls
                  value={filters}
                  onChange={(next) => {
                    const mitModi = { ...next, modes };
                    setFilters(mitModi);
                    storage.setFilters(mitModi);
                    /*
                      Wie in der Maske: Filter aendern heisst neu suchen. Hier
                      fehlte der Aufruf — die Wahl galt erst bei der naechsten
                      Verbindung (gemeldet 18.12.).
                    */
                    onOptionsChange?.({
                      date: manualDate ? date : "",
                      time: manualTime ? time : "",
                      arrival,
                      options: mitModi,
                    });
                    trayZuklappen();
                  }}
                />
              </div>
            ) : null}
          </>
        )}

        {/*
          Dropdown der „+"-Kugel: oben in der Karte ein Suchfeld wie in der
          Maske. Auswahl legt den Favoriten an und schliesst die Auswahl.
        */}


      </div>
    </div>
  );
}
