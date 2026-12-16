"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Stop } from "@/domain/stop";
import { storage } from "@/lib/storage";
import { placePrefix, stripPlacePrefix, withPlacePrefix } from "@/lib/efaPlace";
import { Icon } from "@/components/ui/Icon";
import { motIcon, motKind } from "@/components/ui/mot";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/cn";
import { buildRingNodes } from "./ringNodes";

/** Kennung der Mitte (eigener Standort) — kein Halt. */
const HERE_ID = "__here__";
/** Mittelpunkt und Radius des Rings in Prozent der (quadratischen) Buehne. */
const RING_CENTER = { x: 50, y: 45 };
const RING_RADIUS = 35;

/** Wie lange das Einrasten gezeigt wird, bevor die Suche oeffnet (ms). */
const SNAP_MS = 520;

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

export interface RingSearchProps {
  /** Eigener Standort als Ort; ohne ihn gibt es keine Mitte. */
  here: Stop | null;
  /**
   * Escape verlaesst den Ring und zeigt wieder die Suchmaske. Umgeschaltet
   * wird sonst in den Einstellungen (Wunsch 16.12.).
   */
  onShowMask: () => void;
  onSearch: (from: Stop, to: Stop) => void;
  /** Zugeklappt (wenn eine Suche angezeigt wird): nur eine schmale Leiste. */
  compact: boolean;
  /** Leiste antippen: Ring wieder aufklappen. */
  onExpand: () => void;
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
  locked: boolean;
  /** Seit dem Einrasten vergangene Frame-Zeit (s) — uhrunabhaengig. */
  elapsed: number;
  last: number;
  raf: number;
  onDone?: () => void;
}

/** Mittelpunkt eines Knotens in Prozent der Buehne (Mitte = eigener Standort). */
function centerOf(id: string, nodes: Stop[]): { x: number; y: number } | null {
  if (id === HERE_ID) return { ...RING_CENTER };
  const index = nodes.findIndex((node) => node.id === id);
  if (index < 0) return null;
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / nodes.length;
  return {
    x: RING_CENTER.x + RING_RADIUS * Math.cos(angle),
    y: RING_CENTER.y + RING_RADIUS * Math.sin(angle),
  };
}

/**
 * Ein Halt am Ring: Kreis mit Verkehrsmittel-Symbol, Name und Ort darunter.
 * Bewusst ohne Abfahrtszeit — die Minuten dort brachten keinen Zusatzwert
 * und kosteten je Kreis einen eigenen EFA-Abruf (Wunsch 16.12.).
 */
function RingNode({
  stop,
  index,
  count,
  active,
  source,
  targeting,
  snapped,
  onDown,
  onTap,
}: {
  stop: Stop;
  index: number;
  count: number;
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
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
  const x = RING_CENTER.x + RING_RADIUS * Math.cos(angle);
  const y = RING_CENTER.y + RING_RADIUS * Math.sin(angle);
  /*
    Favoriten liegen MIT Orts-Praefix im Speicher („Bozen, Busbahnhof") —
    angezeigt wird wie in der Vorschlagsliste der kurze Name, der Ort steht
    klein darunter. Fehlt `place` (aeltere Eintraege), wird er aus dem Praefix
    gelesen.
  */
  const place = stop.place ?? placePrefix(stop.name) ?? "";
  const name = stripPlacePrefix(stop.name, place);
  const label = withPlacePrefix(place, name);

  return (
    <div data-ring-id={stop.id} className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
      <button
        type="button"
        aria-label={label}
        title={label}
        onPointerDown={(event) => onDown(event, stop.id)}
        onClick={() => onTap(stop.id)}
        className={cn(
          "absolute left-0 top-0 z-20 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border bg-[var(--surface)] shadow-[var(--shadow-panel)] transition-[border-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
          active || source || targeting || snapped
            ? "border-[var(--brand)] ring-2 ring-[var(--brand)]"
            : "border-[var(--line)]",
        )}
      >
        <Icon name={motIcon(motKind(stop.modes))} size={20} className="text-[var(--brand)]" />
      </button>
      {/*
        Wie in der Vorschlagsliste: Name oben, Ort darunter. Bewusst NICHT
        gekuerzt (mit „…" erkennt man den Halt nicht mehr) — lange Namen
        brechen um, statt zu verschwinden.
      */}
      <div className="absolute left-0 top-6 w-24 -translate-x-1/2 text-center">
        <p className="text-xs font-semibold leading-tight text-[var(--ink)]">{name}</p>
        {place ? <p className="text-[11px] leading-tight text-[var(--ink-muted)]">{place}</p> : null}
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
export function RingSearch({ here, onShowMask, onSearch, compact, onExpand }: RingSearchProps) {
  const t = useT();
  const [nodes, setNodes] = useState<Stop[]>([]);
  const [pickedFrom, setPickedFrom] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [locked, setLocked] = useState<{ fromId: string; toId: string } | null>(null);
  /*
    Zuklappen: Der Ring bleibt kurz im Baum, damit die Kreise sichtbar nach
    oben in die Leiste wandern; danach wird er entfernt (Wunsch 16.12.).
  */
  const [collapsed, setCollapsed] = useState(compact);
  useEffect(() => {
    if (!compact) {
      setCollapsed(false);
      return;
    }
    const timer = setTimeout(() => setCollapsed(true), 260);
    return () => clearTimeout(timer);
  }, [compact]);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const haloRef = useRef<SVGPathElement | null>(null);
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

  // Halte frisch aus dem Speicher lesen (Favoriten zuerst).
  useEffect(() => {
    setNodes(buildRingNodes(storage.favorites(), storage.recentStops(), here?.id ?? null));
  }, [here?.id]);

  // Unmount: rAF sauber beenden.
  useEffect(() => () => {
    const running = threadRef.current;
    if (running) cancelFrame(running.raf);
    threadRef.current = null;
  }, []);

  // Escape geht zurueck zur Maske.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onShowMaskRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Zuklappen: einen laufenden Faden anhalten (kein rAF im Hintergrund).
  useEffect(() => {
    if (!compact) return;
    const s = threadRef.current;
    if (s) cancelFrame(s.raf);
    threadRef.current = null;
    pathRef.current?.setAttribute("d", "");
    haloRef.current?.setAttribute("d", "");
  }, [compact]);

  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const resolve = (id: string): Stop | null => (id === HERE_ID ? here : byId.get(id) ?? null);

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
    s.elapsed += dt;

    /*
      Endpunkt als gedaempfte Feder (semi-implizites Euler): K steuert die
      Steifigkeit, C die Daempfung. C < 2*sqrt(K) → leichtes Ueberschwingen,
      das ist das „Einrasten". Einheiten: Prozent der Buehne pro Sekunde.
    */
    const K = 200;
    const C = 15;
    s.vx += (K * (s.tx - s.bx) - C * s.vx) * dt;
    s.vy += (K * (s.ty - s.by) - C * s.vy) * dt;
    s.bx += s.vx * dt;
    s.by += s.vy * dt;

    /*
      Biegung wie ein Faden: das seitliche Nachhinken des Endpunkts zieht die
      Mitte zur Seite; beim Einrasten ist das Ziel 0, die einmal angestossene
      Schwingung klingt gedaempft ab („Pluck").
    */
    const dx = s.bx - s.ax;
    const dy = s.by - s.ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const lagPerp = (s.tx - s.bx) * nx + (s.ty - s.by) * ny;
    const bendTarget = s.locked ? 0 : Math.max(-16, Math.min(16, -lagPerp * 0.9));
    const KB = 120;
    const CB = 8;
    s.bendVel += (KB * (bendTarget - s.bend) - CB * s.bendVel) * dt;
    s.bend += s.bendVel * dt;

    drawThread(s);

    if (s.locked && s.elapsed > SNAP_MS / 1000) {
      const done = s.onDone;
      threadRef.current = null;
      cancelFrame(s.raf);
      paint("");
      done?.();
      return;
    }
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
      locked: false,
      elapsed: 0,
      last: performance.now(),
      raf: 0,
    };
    threadRef.current.raf = scheduleFrame(tick);
  }

  function aimThread(tx: number, ty: number) {
    const s = threadRef.current;
    if (s && !s.locked) {
      s.tx = tx;
      s.ty = ty;
    }
  }

  /**
   * Erste Bewegung: den Endpunkt direkt an den Finger setzen statt ihn erst
   * zur Feder auflaufen zu lassen. Sonst haengt der Faden beim Losziehen
   * sichtbar hinterher und wirkt „erst spaeter da" (Wunsch 16.12.).
   */
  function snapThread(tx: number, ty: number) {
    const s = threadRef.current;
    if (!s || s.locked) return;
    s.tx = tx;
    s.ty = ty;
    s.bx = tx;
    s.by = ty;
    s.vx = 0;
    s.vy = 0;
  }

  function lockThread(tx: number, ty: number, onDone: () => void) {
    const s = threadRef.current;
    if (!s) return;
    s.tx = tx;
    s.ty = ty;
    s.locked = true;
    s.elapsed = 0;
    s.onDone = onDone;
    // Querimpuls proportional zur Reststrecke: nah = sanft, weit = kraeftig.
    const dist = Math.hypot(tx - s.bx, ty - s.by);
    s.bendVel += 16 + Math.min(34, dist);
  }

  const finalize = (fromId: string, toId: string) => {
    const from = resolve(fromId);
    const to = resolve(toId);
    const a = centerOf(fromId, nodes);
    const b = centerOf(toId, nodes);
    if (!from || !to || from.id === to.id || !a || !b) return;
    setPickedFrom(null);
    setDrag(null);
    setLocked({ fromId, toId });
    const onDone = () => onSearchRef.current(from, to);
    // „Bewegung reduzieren": kein Federspiel, sofort suchen.
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    if (reduced) {
      stopThread();
      onDone();
      return;
    }
    if (threadRef.current) {
      lockThread(b.x, b.y, onDone);
    } else {
      // Tipp → Tipp: den Faden von A nach B „werfen".
      startThread(a.x, a.y, b.x, b.y);
      lockThread(b.x, b.y, onDone);
    }
  };

  const tap = (id: string) => {
    setLocked(null);
    if (pickedFrom == null) {
      setPickedFrom(id);
      return;
    }
    if (pickedFrom === id) {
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
    return el?.closest("[data-ring-id]")?.getAttribute("data-ring-id") ?? null;
  };

  const onDown = (event: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0) return;
    movedRef.current = false;
    seedUntilRef.current = performance.now() + 120;
    tapHandledRef.current = false;
    fromRef.current = id;
    startRef.current = { x: event.clientX, y: event.clientY };
    const point = toPct(event.clientX, event.clientY);
    setLocked(null);
    setDrag({ fromId: id, x: point.x, y: point.y, targetId: null });
    const a = centerOf(id, nodes);
    if (a) startThread(a.x, a.y, point.x, point.y);
  };

  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!fromRef.current || !startRef.current) return;
    const dx = event.clientX - startRef.current.x;
    const dy = event.clientY - startRef.current.y;
    if (!movedRef.current && Math.hypot(dx, dy) > 6) {
      movedRef.current = true;
      // Jetzt ist es eine Zieh-Geste: den Pointer an die Buehne binden.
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
    setDrag((current) => (current ? { ...current, x: point.x, y: point.y, targetId } : current));
    const targetCenter = targetId ? centerOf(targetId, nodes) : null;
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
    tap(id);
  };

  /*
    Zuklappen (waehrend eine Suche angezeigt wird): Der Ring schrumpft nach
    oben in die schmale Leiste, die dann an seiner Stelle steht (Wunsch
    16.12.). Der Ring bleibt dafuer einen Moment im Baum — danach wird er
    entfernt, damit die Ergebnisliste nicht von unsichtbaren Knoepfen
    ueberlagert wird.
  */
  const hereActive = pickedFrom === HERE_ID;
  const hereSource = drag?.fromId === HERE_ID;
  const hereTargeting = drag?.targetId === HERE_ID;
  const hereSnapped = locked?.toId === HERE_ID;

  return (
    <div className="absolute inset-x-0 top-0 z-40 flex justify-start p-2 md:static md:z-auto md:w-full md:p-0">
      {collapsed && compact ? null : (
        <div
          data-search-card={compact ? undefined : ""}
          data-testid="ring-search"
          role="region"
          aria-label={t("ring.title")}
          aria-hidden={compact || undefined}
          inert={compact || undefined}
          className="ring-collapse relative w-full rounded-[var(--radius-sheet)] bg-[var(--surface)] p-2 shadow-[var(--shadow-sheet)] max-md:rounded-[var(--radius-sheet)]"
          data-compact={compact ? "1" : ""}
          data-picked={pickedFrom ?? ""}
          data-locked={locked ? "1" : ""}
        >
        <div
          ref={stageRef}
          className="relative mx-auto aspect-square w-full max-w-[380px] touch-none select-none"
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {/* Mitte: eigener Standort. Ohne Ort bleibt sie aus. */}
          <div data-ring-id={HERE_ID} className="absolute" style={{ left: `${RING_CENTER.x}%`, top: `${RING_CENTER.y}%` }}>
            <button
              type="button"
              aria-label={t("ring.here")}
              disabled={!here}
              onPointerDown={(event) => onDown(event, HERE_ID)}
              onClick={() => onTapClick(HERE_ID)}
              className={cn(
                "absolute left-0 top-0 z-20 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[var(--brand)] text-[var(--on-line)] shadow-[var(--shadow-panel)] transition-[box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-out)] disabled:opacity-40",
                (hereActive || hereSource || hereTargeting || hereSnapped) &&
                  "ring-4 ring-[var(--brand-soft)]",
              )}
            >
              <Icon name="locate-fixed" size={20} />
            </button>
            <span className="absolute left-0 top-6 w-28 -translate-x-1/2 text-center text-xs font-semibold leading-tight text-[var(--ink)]">
              {t("ring.here")}
            </span>
          </div>

          {nodes.map((stop, index) => (
            <RingNode
              key={stop.id}
              stop={stop}
              index={index}
              count={nodes.length}
              active={pickedFrom === stop.id}
              source={drag?.fromId === stop.id}
              targeting={drag?.targetId === stop.id && drag?.fromId !== stop.id}
              snapped={locked?.toId === stop.id}
              onDown={onDown}
              onTap={onTapClick}
            />
          ))}

          {/* Faden: unter den Kreisen (z-10), ueber den Schriften. */}
          <svg
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path ref={haloRef} className="ring-halo" />
            <path ref={pathRef} className="ring-line" />
          </svg>
        </div>

        <p className="mt-1 text-center text-xs text-[var(--ink-muted)]">
          {nodes.length ? t("ring.hint") : t("ring.empty")}
        </p>
      </div>
      )}

      {compact ? (
        /*
          Zugeklappte Leiste: erscheint erst, wenn die Kreise oben angekommen
          sind (`ring-compact-in` hat die Verzoegerung). Antippen klappt den
          Ring wieder auf — so bleibt die Ergebnisliste sichtbar, wie bei der
          normalen Maske.
        */
        <div
          className="ring-compact-in absolute inset-x-0 top-0 h-11 rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]"
          data-search-card=""
          data-testid="ring-compact"
        >
          <button
            type="button"
            onClick={onExpand}
            aria-label={t("ring.open")}
            aria-expanded={false}
            className="grid h-full w-full place-items-center rounded-[var(--radius-sheet)] text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--canvas)]"
          >
            <Icon name="chevron-down" size={18} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
