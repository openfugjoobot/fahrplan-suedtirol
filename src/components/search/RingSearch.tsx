"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import type { Stop } from "@/domain/stop";
import { storage } from "@/lib/storage";
import { useDepartures } from "@/hooks/useDepartures";
import { Icon } from "@/components/ui/Icon";
import { motIcon, motKind } from "@/components/ui/mot";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/cn";
import { buildRingNodes } from "./ringNodes";

/** Kennung der Mitte „Hier" — kein Halt, sondern der eigene Standort. */
const HERE_ID = "__here__";
/** Mittelpunkt und Radius des Rings in Prozent der (quadratischen) Buehne. */
const RING_CENTER = { x: 50, y: 46 };
const RING_RADIUS = 31;

export interface RingSearchProps {
  open: boolean;
  /** Eigener Standort als Ort; ohne ihn gibt es keine „Hier"-Mitte. */
  here: Stop | null;
  onClose: () => void;
  onSearch: (from: Stop, to: Stop) => void;
}

interface DragState {
  fromId: string;
  x: number;
  y: number;
  targetId: string | null;
}

/** Mittelpunkt eines Knotens in Prozent der Buehne (Mitte = „Hier"). */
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
 * Ein Halt am Ring. Die naechste Abfahrt wird mitgeladen und alle 30 s
 * aktualisiert (`useDepartures` → react-query-Intervall) — dieselben Keys wie
 * die normale Abfahrtsliste, also kein Doppelabruf.
 */
function RingNode({
  stop,
  index,
  count,
  active,
  dragging,
  onDown,
  onTap,
}: {
  stop: Stop;
  index: number;
  count: number;
  active: boolean;
  /** Aus diesem Kreis wird gerade gezogen — er waechst dann. */
  dragging: boolean;
  onDown: (event: ReactPointerEvent<HTMLButtonElement>, id: string) => void;
  onTap: (id: string) => void;
}) {
  const t = useT();
  // `limit: 2`, nicht 1: EFA liefert bei `limit=1` eine leere Liste.
  const { data } = useDepartures(stop.id, null, 500, 2, false, {}, true);
  const naechste = data?.departures?.[0]?.countdownMin ?? null;
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
  const x = RING_CENTER.x + RING_RADIUS * Math.cos(angle);
  const y = RING_CENTER.y + RING_RADIUS * Math.sin(angle);
  // Vollständiger Name (mit Ort) als Vorlese-/Tooltip-Text.
  const label = `${stop.name}${stop.place ? `, ${stop.place}` : ""}`;

  return (
    <div data-ring-id={stop.id} className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
      <button
        type="button"
        aria-label={label}
        title={label}
        onPointerDown={(event) => onDown(event, stop.id)}
        onClick={() => onTap(stop.id)}
        className={cn(
          "absolute left-0 top-0 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border bg-[var(--surface)] shadow-[var(--shadow-panel)] transition-transform duration-[var(--motion-base)] ease-[var(--ease-out)]",
          active ? "border-[var(--brand)] ring-2 ring-[var(--brand)]" : "border-[var(--line)]",
          dragging && "z-10 scale-[1.6]",
        )}
      >
        <Icon name={motIcon(motKind(stop.modes))} size={20} className="text-[var(--brand)]" />
      </button>
      <div className="absolute left-0 top-6 w-24 -translate-x-1/2 text-center">
        <p className="truncate text-xs font-semibold text-[var(--ink)]">{stop.name}</p>
        {naechste != null ? (
          <p className="mt-0.5 inline-block rounded-full bg-[var(--brand-soft)] px-1.5 text-[11px] font-medium text-[var(--brand-strong)]">
            {naechste <= 0 ? t("ring.now") : t("ring.inMinutes", { count: String(naechste) })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Schnellwahl: Start und Ziel bequem per Ziehen (oder Antippen) waehlen.
 *
 * Additiv zur Suchmaske — ersetzt sie nicht. Mitte ist der eigene Standort;
 * aussen stehen bis zu sechs Favoriten/zuletzt gesuchte Halte. Ziehen von
 * „Hier" oder von einem Halt auf einen anderen setzt Start/Ziel; ein kurzer
 * Tipp waehlt nacheinander Start und Ziel (Tastatur/Screenreader).
 *
 * Die Linie folgt waehrend des Ziehens dem Finger und „rastet" beim Loslassen
 * animiert ein. Danach oeffnet sich die normale Verbindungssuche.
 */
export function RingSearch({ open, here, onClose, onSearch }: RingSearchProps) {
  const t = useT();
  const [nodes, setNodes] = useState<Stop[]>([]);
  const [pickedFrom, setPickedFrom] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [locked, setLocked] = useState<{ fromId: string; toId: string } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const fromRef = useRef<string | null>(null);
  const movedRef = useRef(false);
  /** Ein Pointer-Tipp hat schon gewaehlt — der nachfolgende `click` faellt weg. */
  const tapHandledRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  // Beim Oeffnen die Halte frisch aus dem Speicher lesen (Favoriten zuerst).
  useEffect(() => {
    if (!open) return;
    setNodes(buildRingNodes(storage.favorites(), storage.recentStops(), here?.id ?? null));
    setPickedFrom(null);
    setDrag(null);
    setLocked(null);
  }, [open, here?.id]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);

  const resolve = (id: string): Stop | null => (id === HERE_ID ? here : byId.get(id) ?? null);

  const finalize = (fromId: string, toId: string) => {
    const from = resolve(fromId);
    const to = resolve(toId);
    if (!from || !to || from.id === to.id) return;
    setLocked({ fromId, toId });
    setPickedFrom(null);
    setDrag(null);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => onSearchRef.current(from, to), 260);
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
    tapHandledRef.current = false;
    fromRef.current = id;
    startRef.current = { x: event.clientX, y: event.clientY };
    /*
      Pointer erst beim echten Ziehen greifen (in `onMove`). Sofortiges
      `setPointerCapture` schickt auch den `click` an die Buehne statt an den
      Knopf — ein normaler Tipp loeste dann nichts aus.
    */
    const point = toPct(event.clientX, event.clientY);
    // Die Tap-Auswahl NICHT loeschen: der zweite Tipp soll den Start behalten.
    setLocked(null);
    setDrag({ fromId: id, x: point.x, y: point.y, targetId: null });
  };

  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag || !startRef.current) return;
    const dx = event.clientX - startRef.current.x;
    const dy = event.clientY - startRef.current.y;
    if (!movedRef.current && Math.hypot(dx, dy) > 6) {
      movedRef.current = true;
      // Jetzt ist es eine Zieh-Geste: den Pointer an die Buehne binden.
      stageRef.current?.setPointerCapture?.(event.pointerId);
    }
    const point = toPct(event.clientX, event.clientY);
    setDrag({ ...drag, x: point.x, y: point.y, targetId: hitTest(event.clientX, event.clientY) });
  };

  const onUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag || !fromRef.current) return;
    const source = fromRef.current;
    const moved = movedRef.current;
    if (moved) stageRef.current?.releasePointerCapture?.(event.pointerId);
    setDrag(null);
    fromRef.current = null;
    startRef.current = null;
    if (!moved) {
      /*
        Tipp direkt hier abwickeln, nicht ueber `click`: waehrend der
        Pointer-Geste aendert sich die Groesse des Knopfs, und der Browser
        verwirft den `click` dann. `tapHandledRef` haelt den zusaetzlichen
        Browser-Klick fern; Tastatur/Screenreader laufen weiterhin ueber
        `onClick`.
      */
      tapHandledRef.current = true;
      tap(source);
      return;
    }
    const target = hitTest(event.clientX, event.clientY);
    if (target && target !== source) finalize(source, target);
  };

  /** Klick ohne vorangegangene Pointer-Geste (Tastatur, Screenreader). */
  const onTapClick = (id: string) => {
    if (tapHandledRef.current) {
      tapHandledRef.current = false;
      return;
    }
    tap(id);
  };

  if (!open) return null;

  let line: { from: { x: number; y: number }; to: { x: number; y: number }; locked: boolean } | null = null;
  if (locked) {
    const from = centerOf(locked.fromId, nodes);
    const to = centerOf(locked.toId, nodes);
    if (from && to) line = { from, to, locked: true };
  } else if (drag) {
    const from = centerOf(drag.fromId, nodes);
    const snapped = drag.targetId && drag.targetId !== drag.fromId ? centerOf(drag.targetId, nodes) : null;
    if (from) line = { from, to: snapped ?? { x: drag.x, y: drag.y }, locked: false };
  }

  const hereActive = pickedFrom === HERE_ID;

  // Portal an <body>: sonst liegt das Overlay in einem `z-10`-Container unter
  // der Suchmaske (z-40) und Klicks auf die Knoten werden abgefangen.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--scrim)] p-2"
      role="dialog"
      aria-modal="true"
      aria-label={t("ring.title")}
      data-picked={pickedFrom ?? ""}
      data-locked={locked ? "1" : ""}
    >
      <div className="w-full max-w-[440px] rounded-[var(--radius-sheet)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sheet)]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--ink)]">{t("ring.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("ring.close")}
            className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div
          ref={stageRef}
          className="relative mx-auto mt-1 aspect-square w-full max-w-[360px] touch-none select-none"
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {line ? (
              <path
                d={`M ${line.from.x} ${line.from.y} L ${line.to.x} ${line.to.y}`}
                pathLength={1}
                vectorEffect="non-scaling-stroke"
                className={cn("ring-line", line.locked && "ring-line--lock")}
              />
            ) : null}
          </svg>

          {/* Mitte: eigener Standort. Ohne Ort bleibt sie aus. */}
          <div data-ring-id={HERE_ID} className="absolute" style={{ left: `${RING_CENTER.x}%`, top: `${RING_CENTER.y}%` }}>
            <button
              type="button"
              aria-label={t("ring.here")}
              disabled={!here}
              onPointerDown={(event) => onDown(event, HERE_ID)}
              onClick={() => onTapClick(HERE_ID)}
              className={cn(
                "absolute left-0 top-0 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[var(--brand)] text-[var(--on-line)] shadow-[var(--shadow-panel)] transition-transform duration-[var(--motion-base)] ease-[var(--ease-out)] disabled:opacity-40",
                hereActive && "ring-4 ring-[var(--brand-soft)]",
                drag?.fromId === HERE_ID && "z-10 scale-[1.6]",
              )}
            >
              <Icon name="locate-fixed" size={20} />
            </button>
            <span className="absolute left-0 top-6 w-24 -translate-x-1/2 text-center text-xs font-semibold text-[var(--ink)]">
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
              dragging={drag?.fromId === stop.id}
              onDown={onDown}
              onTap={onTapClick}
            />
          ))}
        </div>

        <p className="mt-1 text-center text-xs text-[var(--ink-muted)]">
          {nodes.length ? t("ring.hint") : t("ring.empty")}
        </p>
      </div>
    </div>,
    document.body,
  );
}
