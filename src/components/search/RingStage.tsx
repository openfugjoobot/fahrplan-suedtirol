"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { Stop } from "@/domain/stop";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";
import {
  bandPath,
  createBand,
  stepBand,
  straightBandPath,
  type Vec2,
} from "./chainBand";
import { STAGE_HEIGHT_CSS, ringLayout } from "./ringLayout";
import { RingNode } from "./RingNode";
import {
  aimThread as aimThreadState,
  snapThread as snapThreadState,
  startThread as startThreadState,
  stepThread,
  threadPath,
  type ThreadState,
} from "./ringThread";
import {
  DIM_NODE,
  RING_NODE_BUTTON,
  RING_NODE_GOAL,
  RING_NODE_GOAL_HIGHLIGHT,
  RING_NODE_HIGHLIGHT,
  RING_NODE_IDLE,
} from "./stopNode";

/** Vor dem ersten Bild messen, ohne beim Server-Rendern zu warnen. */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Kennung der Mitte (eigener Standort) — kein Halt. */
export const RING_HERE_ID = "__here__";
/** Kennung des Plus-Platzes: dort beginnt die Suche nach einem neuen Favoriten. */
const ADD_ID = "__add__";
/** Kennung der Lupe: dort beginnt die Suche nach einem temporären Halt. */
const SEARCH_ID = "__search__";

/** So lange muss man einen Kreis halten, um ihn zu entfernen (ms). */
const LONG_PRESS_MS = 550;
/** Zwei Tipps auf denselben Kreis innerhalb dieser Zeit = Doppeltipp (ms). */
const DOUBLE_TAP_MS = 450;

interface DragState {
  fromId: string;
  x: number;
  y: number;
  targetId: string | null;
}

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

/** Weiches Auslaufen für die Attract-Geste. */
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export interface RingStageProps {
  /** Eigener Standort als Ort; ohne ihn gibt es keine Mitte. */
  here: Stop | null;
  /** Halte am Ring (Favoriten, Temp-Kugel oder feste Demo-Halte). */
  stops: readonly Stop[];
  /** Gibt es das Plus („Neuer Favorit")? Nur aufgeklappt und bei Platz. */
  canAdd: boolean;
  /** Zugeklappt (wenn eine Suche angezeigt wird): Kreise in einer Zeile. */
  compact: boolean;
  /** Start und Ziel der angezeigten Suche. */
  fromId?: string | null;
  toId?: string | null;
  fromStop?: Stop | null;
  toStop?: Stop | null;
  /** Zwei Halte gewählt: die Suche startet. */
  onSearch: (from: Stop, to: Stop) => void;
  /** Doppeltipp auf einen Kreis: Abfahrten von dort anzeigen. */
  onDepartures?: (stop: Stop) => void;
  /** Mitte noch unbekannt: erneut orten. */
  onLocateHere?: () => void;
  /** Ortung ist gescheitert (Zeitlimit, Berechtigung entzogen). */
  locationError?: boolean;
  /** Zugeklappt: Tipp auf die freie Fläche klappt wieder auf. */
  onExpand?: () => void;
  /** Doppelklick auf eine leere Stelle: zur Suchmaske wechseln. */
  onSwitchMode?: () => void;
  /** Eine Geste beginnt — der Aufrufer schließt dann sein Suchfeld. */
  onGestureStart?: () => void;
  /** Tipp/Ziehen auf die Lupe. `sourceId` ist der schon gewählte Start. */
  onSearchAction?: (sourceId: string | null) => void;
  /** Tipp/Ziehen auf das Plus. `sourceId` ist der schon gewählte Start. */
  onAddAction?: (sourceId: string | null) => void;
  /** Gesetzt: die Lupe ist ein Link (Landing) statt eines Knopfs (App). */
  searchHref?: string;
  /** Suchfeld der Lupe ist offen (nur App). */
  searchExpanded?: boolean;
  /** Suchfeld des Plus ist offen (nur App). */
  addExpanded?: boolean;
  /** Langer Druck markiert einen Kreis zum Entfernen (Standard: an). */
  removable?: boolean;
  /** Minus am markierten Kreis wurde gedrückt. */
  onRemove?: (stop: Stop) => void;
  /** Info-Knopf oben rechts (Standard: an). */
  showInfo?: boolean;
  /** Suchfeld offen: Bühne tritt zurück und wird `inert`. */
  pickerOpen?: boolean;
  /** Das Suchfeld selbst (App); steht im Kartenfluss über der Bühne. */
  pickerPanel?: ReactNode;
  /** Bedienleiste unter der Bühne (App: Verkehrsmittel, Uhrzeit, Filter). */
  footer?: ReactNode;
  /** Landing: einmalige Andeutung eines Zugs, ohne Suche auszulösen. */
  attract?: boolean;
  /** Kennung für Tests; die Auskunft nutzt `ring-search`. */
  testId?: string;
  /** Beschriftung der Region. */
  label?: string;
}

/**
 * Die Schnellwahl-Bühne: Kreise, Faden, Ziehen und Einrasten.
 *
 * Derselbe Code steht in der Auskunft und auf der Landing Page — die
 * Geometrie kommt aus `ringLayout`, die Feder aus `ringThread`, das Band aus
 * `chainBand`, die Kreise aus `RingNode`. Was den beiden Ansichten
 * unterscheidet, kommt von außen: die Auskunft hängt Suchfeld und
 * Bedienleiste als Slots an, die Landing Page nur die Verbindungsliste.
 */
export function RingStage({
  here,
  stops,
  canAdd,
  compact,
  fromId = null,
  toId = null,
  fromStop = null,
  toStop = null,
  onSearch,
  onDepartures,
  onLocateHere,
  locationError = false,
  onExpand,
  onSwitchMode,
  onGestureStart,
  onSearchAction,
  onAddAction,
  searchHref,
  searchExpanded = false,
  addExpanded = false,
  removable = true,
  onRemove,
  showInfo = true,
  pickerOpen = false,
  pickerPanel,
  footer,
  attract = false,
  testId = "ring-search",
  label,
}: RingStageProps) {
  const t = useT();
  const [pickedFrom, setPickedFrom] = useState<string | null>(null);
  /** Info-Popover oben rechts offen? */
  const [infoOpen, setInfoOpen] = useState(false);
  /** Kreis, der per langem Halten zum Entfernen markiert ist. */
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [locked, setLocked] = useState<{ fromId: string; toId: string } | null>(null);
  const [stageSize, setStageSize] = useState(0);
  const [layoutReady, setLayoutReady] = useState(false);
  const [remPx, setRemPx] = useState(() => {
    if (typeof window === "undefined" || typeof getComputedStyle !== "function") return 16;
    const wert = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return Number.isFinite(wert) && wert > 0 ? wert : 16;
  });
  const [rowLabelHeightPx, setRowLabelHeightPx] = useState(0);
  const [ringLabelHeightPx, setRingLabelHeightPx] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const haloRef = useRef<SVGPathElement | null>(null);
  const chainLineRef = useRef<SVGPathElement | null>(null);
  const chainHaloRef = useRef<SVGPathElement | null>(null);
  /** Endpunkte der Kette in Prozent — der Physik-Effekt liest sie hier. */
  const chainEndpointsRef = useRef<{ a: Vec2; b: Vec2 } | null>(null);
  /** Die nächste angezeigte Kette beim Erscheinen anreißen (Loslassen). */
  const pluckRef = useRef(false);
  const threadRef = useRef<ThreadState | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const fromRef = useRef<string | null>(null);
  const movedRef = useRef(false);
  /** Bis hierhin folgt der Faden dem Finger 1:1 (kein Nachlauf beim Losziehen). */
  const seedUntilRef = useRef(0);
  /** Ein Pointer-Tipp hat schon gewählt — der nachfolgende `click` fällt weg. */
  const tapHandledRef = useRef(false);
  const infoRef = useRef<HTMLDivElement | null>(null);
  const pressTimerRef = useRef<number>(0);
  /** Letzter Tipp: gleicher Kreis innerhalb des Fensters = Doppeltipp. */
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);
  /** Die einmalige Attract-Geste hat begonnen (oder wurde abgebrochen). */
  const attractStartedRef = useRef(false);
  const attractFrameRef = useRef<number | null>(null);

  /** Immer die aktuelle Fassung für Effekte und Timer (keine veralteten Closures). */
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  const onDeparturesRef = useRef(onDepartures);
  onDeparturesRef.current = onDepartures;
  const onLocateHereRef = useRef(onLocateHere);
  onLocateHereRef.current = onLocateHere;
  const onGestureStartRef = useRef(onGestureStart);
  onGestureStartRef.current = onGestureStart;
  const onSearchActionRef = useRef(onSearchAction);
  onSearchActionRef.current = onSearchAction;
  const onAddActionRef = useRef(onAddAction);
  onAddActionRef.current = onAddAction;
  const infoOpenRef = useRef(false);
  infoOpenRef.current = infoOpen;

  // Bühnenbreite messen: der Ring ist quadratisch, die Zeile ist flach.
  useIsoLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const messen = () => setStageSize(stage.getBoundingClientRect().width);
    messen();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((eintraege) => {
      const entry = eintraege[0];
      if (entry) setStageSize(entry.contentRect.width);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  /*
    Nach dem ersten gemessenen Layout (und einem Frame) Transitionen erlauben.
    Erst wenn Büehnenbreite UND Schriftgröße stehen: sonst fährt die Mitte
    („Dein Standort") beim Einblenden noch einmal von der Vorschau- in die
    endgültige Position.
  */
  useEffect(() => {
    if (stageSize <= 0) return;
    const frame = scheduleFrame(() => setLayoutReady(true));
    return () => cancelFrame(frame);
  }, [stageSize, remPx]);

  // Wurzel-Schriftgröße lesen und bei Wechsel der Schriftstufe nachziehen.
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

  // Unmount: rAF und Longpress-Timer sauber beenden.
  useEffect(() => () => {
    const running = threadRef.current;
    if (running) cancelFrame(running.raf);
    threadRef.current = null;
    if (attractFrameRef.current != null) cancelFrame(attractFrameRef.current);
    window.clearTimeout(pressTimerRef.current);
  }, []);

  /*
    Escape schließt zuerst das Info-Popover. Der Listener wird VOR dem des
    Aufrufers registriert (Kind-Effekt vor Eltern-Effekt) und schluckt den
    Tastendruck nur, solange das Popover offen ist — danach entscheidet der
    Aufrufer über Suchfeld und Maske.
  */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !infoOpenRef.current) return;
      setInfoOpen(false);
      event.stopImmediatePropagation();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /*
    Info-Popover: ein Tipp daneben oder Escape schließt es. Der Knopf selbst
    ist ausgenommen — er schaltet um.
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

  // Suchfeld offen oder zugeklappt: das Info-Popover hat keinen Platz mehr.
  useEffect(() => {
    if (compact || pickerOpen) setInfoOpen(false);
  }, [compact, pickerOpen]);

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
    Laufs gilt nicht mehr. Ohne das blieb der Zielkreis nach dem Zurücksetzen
    eingekreist, obwohl gar keine Suche mehr lief.
  */
  useEffect(() => {
    setLocked(null);
  }, [fromId, toId]);

  /*
    Lösch-Markierung: ein Tipp irgendwo DANEBEN hebt sie wieder auf — wer es
    sich anders überlegt, soll nicht versehentlich im Löschmodus bleiben. Der
    markierte Kreis selbst samt Minus-Knopf ist ausgenommen.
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

  const byId = useMemo(() => new Map(stops.map((node) => [node.id, node])), [stops]);
  /*
    Ist der Halt der eigene Standort? Die Mitte heißt intern `__here__`, in
    der Suche steht aber die GPS-Kennung (`here.id`) — beides muss zählen,
    sonst fehlt der Faden, wenn Standort Start oder Ziel ist.
  */
  const isHere = (id: string | null | undefined): boolean =>
    id != null && (id === RING_HERE_ID || (here?.id != null && id === here.id));
  const resolve = (id: string): Stop | null =>
    isHere(id)
      ? here
      : byId.get(id) ?? (fromStop?.id === id ? fromStop : toStop?.id === id ? toStop : null);

  /*
    Positionen in Prozent der Bühne: Ring (Mitte plus Radius), zugeklappt die
    Zeile. Die Rechnung steht in `ringLayout.ts`.
  */
  const layout = ringLayout({
    stops: stops.length,
    canAdd,
    compact,
    stageSize,
    remPx,
    ringLabelHeightPx,
    rowLabelHeightPx,
  });
  const {
    ringHeight,
    herePoint,
    nodePoint,
    searchPoint,
    addPoint,
    rowSmall,
    laneWidth,
    horizontal,
    horizontalLane,
  } = layout;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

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
  }, [compact, rowSmall, laneWidth, remPx, stops, t]);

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
  }, [compact, horizontal, remPx, stops, t]);

  const positionOf = (id: string): Vec2 | null => {
    if (isHere(id)) return herePoint;
    const index = stops.findIndex((node) => node.id === id);
    return index < 0 ? null : nodePoint(index);
  };

  // ---------------------------------------------------------------- Faden
  /* Die Physik steht in `ringThread.ts`; hier hängen nur Ref, Frame und SVG. */
  const paint = (d: string) => {
    pathRef.current?.setAttribute("d", d);
    haloRef.current?.setAttribute("d", d);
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
    stepThread(s, now);
    paint(threadPath(s));
    s.raf = scheduleFrame(tick);
  }

  function startThread(ax: number, ay: number, tx: number, ty: number) {
    const running = threadRef.current;
    if (running) cancelFrame(running.raf);
    threadRef.current = startThreadState(ax, ay, tx, ty, performance.now());
    threadRef.current.raf = scheduleFrame(tick);
  }

  function aimThread(tx: number, ty: number) {
    const s = threadRef.current;
    if (s) aimThreadState(s, tx, ty);
  }

  function snapThread(tx: number, ty: number) {
    const s = threadRef.current;
    if (s) snapThreadState(s, tx, ty);
  }

  /** Die laufende Attract-Geste sofort beenden; sie kehrt nie zurück. */
  function stopAttract() {
    attractStartedRef.current = true;
    if (attractFrameRef.current != null) cancelFrame(attractFrameRef.current);
    attractFrameRef.current = null;
  }

  /*
    Einmalige Andeutung beim ersten Sichtbarwerden: der Faden zieht vom ersten
    zum zweiten Kreis und zurück, ohne eine Suche auszulösen. Aus bei
    „Bewegung reduzieren", im versteckten Tab und nach der ersten Nutzergeste.
  */
  useEffect(() => {
    if (!attract || attractStartedRef.current) return;
    if (stops.length < 2 || fromId || toId || pickerOpen) return;
    if (!layoutReady || stageSize <= 0 || compact) return;
    const stage = stageRef.current;
    if (!stage) return;
    if (prefersReducedMotion()) {
      attractStartedRef.current = true;
      return;
    }
    if (typeof IntersectionObserver === "undefined") return;

    const first = stops[0];
    const second = stops[1];
    if (!first || !second) return;

    let visible = false;
    let observer: IntersectionObserver | null = null;
    let frame = 0;

    const start = () => {
      if (attractStartedRef.current) return;
      const current = layoutRef.current;
      const a = current.nodePoint(0);
      const b = current.nodePoint(1);
      attractStartedRef.current = true;
      const beginn = performance.now();
      const duration = 1900;
      setDrag({ fromId: first.id, x: a.x, y: a.y, targetId: null });
      startThread(a.x, a.y, a.x, a.y);

      const schritt = (now: number) => {
        const t = Math.min(1, (now - beginn) / duration);
        let punkt = a;
        let targetId: string | null = null;
        if (t < 0.45) {
          const k = easeOutCubic(t / 0.45) * 0.92;
          punkt = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
        } else if (t < 0.68) {
          punkt = b;
          targetId = second.id;
        } else if (t < 0.9) {
          const k = (t - 0.68) / 0.22;
          punkt = { x: b.x + (a.x - b.x) * k, y: b.y + (a.y - b.y) * k };
        }
        setDrag({ fromId: first.id, x: punkt.x, y: punkt.y, targetId });
        if (now - beginn < 120) snapThread(punkt.x, punkt.y);
        else aimThread(targetId ? b.x : punkt.x, targetId ? b.y : punkt.y);
        if (t < 1) {
          frame = scheduleFrame(schritt);
          attractFrameRef.current = frame;
          return;
        }
        attractFrameRef.current = null;
        setDrag(null);
        stopThread();
      };
      frame = scheduleFrame(schritt);
      attractFrameRef.current = frame;
    };

    const maybeStart = () => {
      if (!visible || document.visibilityState === "hidden") return;
      observer?.disconnect();
      start();
    };

    observer = new IntersectionObserver(
      (eintraege) => {
        if (eintraege.some((eintrag) => eintrag.isIntersecting)) visible = true;
        maybeStart();
      },
      { threshold: 0.35 },
    );
    observer.observe(stage);
    document.addEventListener("visibilitychange", maybeStart);

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", maybeStart);
      if (attractFrameRef.current != null) cancelFrame(attractFrameRef.current);
      attractFrameRef.current = null;
    };
    // `layout`/`startThread` sind bewusst nicht in den Abhängigkeiten: die
    // Geste liest die aktuelle Geometrie aus `layoutRef`, und ein Re-Render
    // während der Animation darf sie nicht abbrechen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    attract,
    stops,
    fromId,
    toId,
    pickerOpen,
    layoutReady,
    stageSize,
    remPx,
    compact,
    ringLabelHeightPx,
    rowLabelHeightPx,
  ]);

  const finalize = (fromId: string, toId: string) => {
    const from = resolve(fromId);
    const to = resolve(toId);
    const a = positionOf(fromId);
    const b = positionOf(toId);
    if (!from || !to || from.id === to.id || !a || !b) return;
    /*
      Band anreißen und den Faden SOFORT übergeben — auch nach einem Tipp.
      Kein Zwischenspiel: das Band wird im Effekt angerissen und schwingt
      sofort aus.
    */
    pluckRef.current = true;
    setPickedFrom(null);
    setDrag(null);
    setRemovingId(null);
    setLocked({ fromId, toId });
    stopThread();
    onSearchRef.current(from, to);
  };

  const tap = (id: string) => {
    const now = performance.now();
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
        anzeigen statt die Auswahl nur aufzuheben.
      */
      if (last && last.id === id && now - last.at < DOUBLE_TAP_MS) {
        const stop = resolve(id);
        lastTapRef.current = null;
        setPickedFrom(null);
        stopThread();
        if (stop) onDeparturesRef.current?.(stop);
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
    stopAttract();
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
    onGestureStartRef.current?.();
    setDrag({ fromId: id, x: point.x, y: point.y, targetId: null });
    const a = positionOf(id);
    if (a) startThread(a.x, a.y, point.x, point.y);
    /*
      Langer Druck (ohne Ziehen): den Kreis zum Entfernen markieren. Der
      Faden wird dabei verworfen, der folgende Klick wählt nichts aus.
    */
    window.clearTimeout(pressTimerRef.current);
    if (!removable) return;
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
      // Jetzt ist es eine Zieh-Geste: kein Entfernen, Pointer an die Bühne binden.
      window.clearTimeout(pressTimerRef.current);
      stageRef.current?.setPointerCapture?.(event.pointerId);
    }
    const point = toPct(event.clientX, event.clientY);
    /*
      Den eigenen Kreis nicht als Ziel zählen: sonst hängt der Faden an dessen
      Mitte, solange der Finger auf dem Label des Startkreises liegt.
    */
    const hit = hitTest(event.clientX, event.clientY);
    const targetId = hit === fromRef.current ? null : hit;
    setDrag((current) => {
      if (!current) return current;
      let next = targetId;
      /*
        Hysterese an der Kugelkante: `elementFromPoint` springt dort zwischen
        Kreis und Bühne, dadurch flackerte das blaue Ziel kurz auf.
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
      Die ersten ~120 ms folgt der Faden dem Finger direkt. Sonst läuft er
      beim Losziehen hinter der Kugel her und ist erst nach ein paar
      Zentimetern zu sehen.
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
    if (targetId === RING_HERE_ID && !here) {
      // Mitte noch unbekannt: orten, keine Verbindung erfinden.
      setDrag(null);
      stopThread();
      onLocateHereRef.current?.();
      return;
    }
    if (targetId === ADD_ID || targetId === SEARCH_ID) {
      /*
        Auf einer Aktionskugel losgelassen: Suchfeld aufgehen lassen, Start
        bleibt gemerkt. Der Aufrufer entscheidet, was daraus wird.
      */
      setDrag(null);
      stopThread();
      if (targetId === SEARCH_ID) onSearchActionRef.current?.(source);
      else onAddActionRef.current?.(source);
      return;
    }
    if (!targetId || targetId === source) {
      setDrag(null);
      stopThread();
      return;
    }
    finalize(source, targetId);
  };

  /** Klick ohne vorangegangene Pointer-Geste (Tastatur, Screenreader). */
  const onTapClick = (id: string) => {
    if (tapHandledRef.current) {
      tapHandledRef.current = false;
      return;
    }
    stopAttract();
    tap(id);
  };

  /*
    Doppelklick auf eine leere Stelle wechselt zur Suchmaske. Kreise, Lupe,
    Plus und Bedienelemente sind ausgenommen: dort ist der Doppeltipp die
    Abfrage (Abfahrten). Nur im offenen Ring.
  */
  const wechsleBeiDoppelklick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (compact || pickerOpen) return;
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

  /*
    Kette der angezeigten Suche: Start und Ziel bleiben eingekreist und mit
    einem leicht durchhängenden Faden verbunden. Während einer neuen Auswahl
    (Tippen, Ziehen) hat der animierte Faden Vorrang.
  */
  const chainGeometry = (() => {
    if (drag || pickedFrom) return null;
    if (!fromId || !toId || fromId === toId) return null;
    const a = positionOf(fromId);
    const b = positionOf(toId);
    if (!a || !b) return null;
    return { a, b, d: `M ${a.x} ${a.y} L ${b.x} ${b.y}` };
  })();

  const chainPath = chainGeometry?.d ?? null;

  /*
    Neue Wahl läuft: die Marken der ALTEN Suche gelten nicht mehr.
  */
  const waehltNeu = pickedFrom !== null || drag !== null;
  const markFrom = waehltNeu ? null : fromId;
  const markTo = waehltNeu ? null : toId;
  const hereActive = pickedFrom === RING_HERE_ID;
  const hereSource = drag?.fromId === RING_HERE_ID || locked?.fromId === RING_HERE_ID;
  const hereTargeting = drag?.targetId === RING_HERE_ID;
  const hereSnapped = locked?.toId === RING_HERE_ID;
  const chainActive = chainPath !== null;
  chainEndpointsRef.current = chainGeometry
    ? { a: chainGeometry.a, b: chainGeometry.b }
    : null;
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
    (vor dem Paint). Mit `useEffect` war für einen Frame der gerade Pfad zu
    sehen — genau das „erst eine gerade Linie, dann die Schwingung".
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
    // Ohne gemessene Bühne (z. B. jsdom) bleibt der statische Pfad stehen.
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
      Beim Erscheinen anreißen: die Verbindung schwingt kurz nach (wie eine
      angerissene Saite) und bleibt danach gerade stehen.
    */
    const shouldPluck = pluckRef.current;
    const band = createBand(a.x, a.y, b.x, b.y, {
      amplitude: shouldPluck ? undefined : 0,
    });
    const paintChain = (d: string) => {
      line.setAttribute("d", d);
      halo.setAttribute("d", d);
    };
    if (!shouldPluck) {
      paintChain(straightBandPath(a.x, a.y, b.x, b.y, width, height));
      return;
    }

    // Start in der Ruhelage; die ersten Frames schwingen bereits aus.
    paintChain(bandPath(band, width, height));
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.max(0.001, (now - last) / 1000);
      last = now;
      const schwingt = stepBand(band, dt);
      paintChain(bandPath(band, width, height));
      if (schwingt) {
        raf = scheduleFrame(frame);
        return;
      }
      // Ausgeschwungen: ab jetzt steht das starre, gerade Band.
      pluckRef.current = false;
      paintChain(straightBandPath(a.x, a.y, b.x, b.y, width, height));
    };
    raf = scheduleFrame(frame);

    return () => cancelFrame(raf);
  }, [chainKey]);
  const hereDimmed = chainActive && !isHere(markFrom) && !isHere(markTo);
  const hereHervorgehoben =
    hereActive || hereSource || hereTargeting || hereSnapped || isHere(markFrom) || isHere(markTo);
  /*
    Zwei Lagen für den Faden:
    - Kette einer angezeigten Suche: hinter Kreisen und Beschriftungen (z-10).
    - Während des Zielens: VOR den normalen Kugeln (z-[25]), aber unter den
      markierten Start-/Zielkreisen (z-[26]).
  */
  const fadenVorne = drag !== null || pickedFrom !== null;
  const restGeblurrt = cn(
    "transition-[filter,opacity] duration-[var(--motion-base)] ease-[var(--ease-out)]",
    infoOpen && "blur-[3px] opacity-50",
  );

  return (
    <div
      data-search-card=""
      data-testid={testId}
      role="region"
      aria-label={label ?? t("ring.title")}
      className={cn(
        "relative w-full",
        compact ? "px-2 py-1.5" : "p-2",
      )}
      data-compact={compact ? "1" : ""}
      data-small={rowSmall ? "1" : ""}
      data-picked={pickedFrom ?? ""}
      data-locked={locked ? "1" : ""}
      onDoubleClick={wechsleBeiDoppelklick}
      onClick={(event) => {
        /*
          Zugeklappt klappt ein Tipp auf die freie Fläche wieder auf. Auf
          Kreisen, dem Plus oder dem Dropdown nicht — die haben ihre eigene
          Aufgabe.
        */
        if (!compact || pickerOpen) return;
        const ziel = event.target as HTMLElement | null;
        if (
          ziel?.closest(
            "[data-ring-id], [data-add], [data-search], [data-testid='ring-picker-menu']",
          )
        ) {
          return;
        }
        onExpand?.();
      }}
    >
      {/*
        Zugeklappt klappt ein Tipp auf die freie Fläche wieder auf. Für
        Tastatur und Screenreader bleibt ein unsichtbarer Knopf, der erst beim
        Fokus sichtbar wird.
      */}
      {compact && !pickerOpen ? (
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
        Info-Knopf oben rechts: erklärt kurz, wie die Schnellwahl
        funktioniert. Vorher stand der Hinweis als Zeile unter dem Ring und
        kostete Höhe.
      */}
      {!compact && !pickerOpen && showInfo ? (
        <div data-ring-info="" className="absolute right-1.5 top-1.5 z-30">
          <IconButton
            icon="info"
            size="md"
            label={t("ring.info")}
            aria-expanded={infoOpen}
            aria-controls="ring-info"
            onClick={() => setInfoOpen((offen) => !offen)}
            className={cn(
              "transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)]",
              infoOpen && "bg-[var(--brand-soft)] text-[var(--brand-strong)]",
            )}
          />
          {infoOpen ? (
            <div
              ref={infoRef}
              id="ring-info"
              role="note"
              className="absolute right-0 top-9 w-52 max-w-[calc(100vw-2rem)] rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] p-2.5 text-xs leading-relaxed shadow-[var(--shadow-panel)]"
            >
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
      ) : null}

      {pickerOpen ? pickerPanel : null}

      {/*
        Ring und Leiste treten zurück, solange das Suchfeld offen ist.
        `inert` nimmt die Kreise aus Fokus und Screenreader, das Raster
        klappt sie weich weg. Gemountet bleibt die Bühne: sonst misst der
        `ResizeObserver` beim Zurückkommen neu, und die Kreise springen.
      */}
      <div
        inert={pickerOpen ? true : undefined}
        aria-hidden={pickerOpen ? true : undefined}
        className={cn(
          "grid overflow-hidden transition-[grid-template-rows,opacity] duration-[var(--motion-base)] ease-[var(--ease-out)] motion-reduce:transition-none",
          pickerOpen ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            ref={stageRef}
            data-blurred={infoOpen ? "1" : undefined}
            data-layout={layoutReady ? "ready" : undefined}
            className={cn(
              "ring-stage relative mx-auto aspect-square min-h-0 w-full max-w-[380px] touch-none select-none",
              infoOpen && "blur-[3px] opacity-50",
            )}
            /*
              Höhe ab dem ersten Frame fest: aufgeklappt die Zielhöhe in rem,
              damit der Wechsel von der Maske nicht erst nach der Messung die
              Unterkante des Panels verschiebt.
            */
            style={{
              height: compact
                ? STAGE_HEIGHT_CSS.row
                : horizontal
                  ? STAGE_HEIGHT_CSS.horizontal
                  : stageSize > 0 && ringHeight > 0
                    ? ringHeight
                    : STAGE_HEIGHT_CSS.ring,
            }}
            onPointerDown={() => stopAttract()}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {/* Mitte: eigener Standort. Ohne Ort bleibt sie aus. */}
            <div
              data-ring-id={RING_HERE_ID}
              data-dim={hereDimmed ? "1" : undefined}
              data-selected={hereHervorgehoben ? "1" : undefined}
              data-goal={isHere(markTo) || hereTargeting || hereSnapped ? "1" : undefined}
              className={cn(
                "ring-node absolute",
                hereDimmed ? DIM_NODE : hereHervorgehoben ? "z-[26]" : "z-20",
              )}
              style={{
                left: `${herePoint.x}%`,
                top: `${herePoint.y}%`,
              }}
            >
              <button
                type="button"
                aria-label={here ? t("ring.here") : t("ring.locateHere")}
                title={here ? t("ring.here") : t("ring.locateHere")}
                onPointerDown={(event) => {
                  // Ohne Standort keine Zieh-Geste: erst orten.
                  if (!here) return;
                  onDown(event, RING_HERE_ID);
                }}
                onClick={() => {
                  if (!here) {
                    onLocateHereRef.current?.();
                    return;
                  }
                  onTapClick(RING_HERE_ID);
                }}
                className={cn(
                  RING_NODE_BUTTON,
                  "disabled:opacity-40",
                  rowSmall ? "size-10" : "size-12",
                  // Eigener Standort hell; als Ziel (auch beim Ziehen) blau.
                  isHere(markTo) || hereTargeting || hereSnapped
                    ? hereHervorgehoben
                      ? RING_NODE_GOAL_HIGHLIGHT
                      : RING_NODE_GOAL
                    : hereHervorgehoben
                      ? RING_NODE_HIGHLIGHT
                      : RING_NODE_IDLE,
                  !here && "opacity-60",
                )}
              >
                <Icon name="locate-fixed" size={rowSmall ? 16 : 20} />
              </button>
              <span
                className="ring-label absolute left-0 top-7 w-28 -translate-x-1/2 text-center text-xs font-semibold leading-tight text-[var(--ink)]"
                style={
                  compact ? { width: laneWidth } : horizontal ? { width: horizontalLane } : undefined
                }
              >
                {t("ring.hereLabel")}
              </span>
            </div>

            {/*
              Lupe: öffnet dasselbe Suchfeld wie das Plus. Auf der Landing
              Page führt sie als Link in die Auskunft — dort sucht man
              wirklich.
            */}
            <div
              data-search=""
              className="ring-node absolute"
              style={{ left: `${searchPoint.x}%`, top: `${searchPoint.y}%` }}
            >
              {searchHref ? (
                <a
                  href={searchHref}
                  aria-label={t("ring.search")}
                  title={t("ring.search")}
                  className={cn(
                    "absolute left-0 top-0 z-20 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-dashed shadow-[var(--shadow-panel)] transition-[width,height,border-color,color,background-color] duration-[var(--motion-base)] ease-[var(--ease-out)]",
                    rowSmall ? "size-10" : "size-12",
                    drag?.targetId === SEARCH_ID
                      ? RING_NODE_GOAL_HIGHLIGHT
                      : "bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]",
                  )}
                >
                  <Icon name="search" size={compact ? 16 : 20} />
                </a>
              ) : (
                <button
                  type="button"
                  aria-label={t("ring.search")}
                  title={t("ring.search")}
                  aria-expanded={searchExpanded}
                  onClick={() => onSearchActionRef.current?.(pickedFrom)}
                  className={cn(
                    "absolute left-0 top-0 z-20 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-dashed shadow-[var(--shadow-panel)] transition-[width,height,border-color,color,background-color] duration-[var(--motion-base)] ease-[var(--ease-out)]",
                    rowSmall ? "size-10" : "size-12",
                    /*
                      Zielen auf die Lupe: derselbe Ziel-Look wie bei den
                      Halten. Ruhe-, Offen- und Ziel-Zustand schließen sich
                      aus; `cn` löst keine Tailwind-Konflikte auf.
                    */
                    drag?.targetId === SEARCH_ID
                      ? RING_NODE_GOAL_HIGHLIGHT
                      : searchExpanded
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                        : "bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]",
                  )}
                >
                  <Icon name="search" size={compact ? 16 : 20} />
                </button>
              )}
              {/* Beschriftung wie bei den Halten. */}
              <span
                className="ring-label absolute left-0 top-7 w-24 -translate-x-1/2 text-center text-xs font-semibold text-[var(--ink-muted)]"
                style={
                  compact ? { width: laneWidth } : horizontal ? { width: horizontalLane } : undefined
                }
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
                  frei ist: Auswahl im Dropdown speichert den Favoriten.
                */}
                <button
                  type="button"
                  aria-label={t("ring.add")}
                  title={t("ring.add")}
                  aria-expanded={addExpanded}
                  onClick={() => onAddActionRef.current?.(null)}
                  className={cn(
                    "absolute left-0 top-0 z-20 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-dashed shadow-[var(--shadow-panel)] transition-[width,height,border-color,color,background-color] duration-[var(--motion-base)] ease-[var(--ease-out)]",
                    rowSmall ? "size-10" : "size-12",
                    /*
                      Zielen auf das Plus: derselbe Ziel-Look wie bei den
                      Halten. Grund-, Rand- und Textfarbe stehen NUR im Ruhe-
                      bzw. Offen-Zustand — `cn` löst keine Konflikte auf.
                    */
                    drag?.targetId === ADD_ID
                      ? RING_NODE_GOAL_HIGHLIGHT
                      : addExpanded
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                        : "bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]",
                  )}
                >
                  <Icon name="plus" size={compact ? 16 : 20} />
                </button>
                {/* Beschriftung wie bei den Halten. */}
                <span
                  className="ring-label absolute left-0 top-7 w-24 -translate-x-1/2 text-center text-xs font-semibold text-[var(--ink-muted)]"
                  style={
                    compact ? { width: laneWidth } : horizontal ? { width: horizontalLane } : undefined
                  }
                >
                  {t("ring.addLabel")}
                </span>
              </div>
            ) : null}

            {stops.map((stop, index) => (
              <RingNode
                key={stop.id}
                stop={stop}
                x={nodePoint(index).x}
                y={nodePoint(index).y}
                labelWidth={compact ? laneWidth : horizontal ? horizontalLane : undefined}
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
                removing={removable && removingId === stop.id}
                onRemove={() => {
                  if (!removable) return;
                  onRemove?.(stop);
                  setRemovingId(null);
                }}
                active={pickedFrom === stop.id}
                source={drag?.fromId === stop.id || locked?.fromId === stop.id}
                targeting={drag?.targetId === stop.id && drag?.fromId !== stop.id}
                snapped={locked?.toId === stop.id}
                onDown={onDown}
                onTap={onTapClick}
              />
            ))}

            {/*
              Faden: beim Zielen vor den normalen Kreisen (z-[25]), sonst
              hinter ihnen (z-10) — in beiden Fällen unter den markierten
              Kreisen (z-[26]).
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
        </div>
      </div>

      {!compact && !pickerOpen ? (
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
          {footer ? <div className={restGeblurrt}>{footer}</div> : null}
        </>
      ) : null}
    </div>
  );
}
