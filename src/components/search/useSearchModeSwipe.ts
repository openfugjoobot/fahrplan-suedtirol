"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";

export type SwipeDirection = "left" | "right";

/**
 * Elemente, auf denen eine Wisch-Geste nicht zwischen den Suchmasken wechseln
 * darf: Bedienelemente, Kartenkreise, Favoriten-Pillen und waagerechte
 * Listen. Dort gehoert die Geste dem Inhalt (Tippen, Scrollen, Sortieren).
 */
const IGNORE_SELECTOR = [
  "button",
  "a",
  "input",
  "textarea",
  "select",
  "option",
  "label",
  "summary",
  "[contenteditable='true']",
  "[role='button']",
  "[role='link']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='switch']",
  "[role='tab']",
  "[role='option']",
  "[role='listbox']",
  "[data-ring-id]",
  "[data-add]",
  "[data-search]",
  "[data-ring-info]",
  "[data-favorite-id]",
  ".fav-scroll",
].join(", ");

/** So weit muss der Finger waagerecht ziehen, damit die Geste zaehlt (px). */
const SWIPE_DISTANCE_PX = 48;
/** Erste Achsenentscheidung: erst ab dieser Bewegung wird gewischt (px). */
const AXIS_LOCK_PX = 12;
/** Schneller Flick zaehlt auch unter der Distanzgrenze (px/ms). */
const FLICK_VELOCITY = 0.11;

interface SwipeState {
  pointerId: number;
  startX: number;
  startY: number;
  axis: "x" | "y" | null;
  active: boolean;
  lastX: number;
  lastTime: number;
  velocity: number;
}

/**
 * Waagerechtes Wischen auf einer leeren Flaeche der Suchkarte. Die Karte folgt
 * dem Finger (transform), beim Loslassen ueber der Schwelle wird umgeschaltet;
 * darunter gleitet sie zurueck. Nur aktiv, solange die Karte aufgeklappt ist.
 */
/** Was der Hook zurückgibt — die Schnittstelle der Suchkarte. */
export interface SearchModeSwipe {
  bind: { onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void };
  style: React.CSSProperties | undefined;
  dragging: boolean;
  settling: boolean;
}

export function useSearchModeSwipe({
  enabled,
  onSwipe,
}: {
  enabled: boolean;
  onSwipe: (direction: SwipeDirection) => void;
}): SearchModeSwipe {
  const stateRef = useRef<SwipeState | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  /** Nach dem Loslassen kurz weiter beschneiden, bis die Rueckkehr-Transition durch ist. */
  const [settling, setSettling] = useState(false);
  const settleTimer = useRef<number | null>(null);

  const settle = () => {
    setSettling(true);
    if (settleTimer.current != null) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null;
      setSettling(false);
    }, 240);
  };

  const reset = () => {
    stateRef.current = null;
    setDragging(false);
    setOffset(0);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabledRef.current || stateRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as Element | null;
    if (target?.closest(IGNORE_SELECTOR)) return;
    stateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      axis: null,
      active: false,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocity: 0,
    };
  };

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const state = stateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;

      if (!state.axis) {
        if (Math.hypot(dx, dy) < AXIS_LOCK_PX) return;
        state.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
        if (state.axis === "y") {
          // Senkrechte Geste: nicht unsere — der Browser darf scrollen.
          stateRef.current = null;
          return;
        }
        state.active = true;
        setDragging(true);
      }
      if (state.axis !== "x") return;
      if (event.cancelable) event.preventDefault();

      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);
      state.velocity = (event.clientX - state.lastX) / dt;
      state.lastX = event.clientX;
      state.lastTime = now;
      setOffset(dx);
    };

    const onUp = (event: PointerEvent) => {
      const state = stateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const wasActive = state.active;
      const dx = event.clientX - state.startX;
      const velocity = state.velocity;
      const still = performance.now() - state.lastTime > 80;
      reset();
      if (!wasActive) return;
      settle();
      const fast = !still && Math.abs(velocity) >= FLICK_VELOCITY;
      if (Math.abs(dx) >= SWIPE_DISTANCE_PX || fast) {
        onSwipeRef.current(dx < 0 ? "left" : "right");
      }
    };

    const onCancel = (event: PointerEvent) => {
      const state = stateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      reset();
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      if (settleTimer.current != null) {
        window.clearTimeout(settleTimer.current);
        settleTimer.current = null;
      }
    };
  }, []);

  /*
    Waehrend des Ziehens keine Transition — der Finger fuehrt. Danach laesst
    die Transition die Karte sauber zurueckgleiten, wenn die Schwelle nicht
    erreicht wurde.
  */
  const style: CSSProperties | undefined =
    dragging || offset !== 0 ? { transform: `translateX(${offset}px)` } : undefined;

  return {
    bind: { onPointerDown },
    style,
    dragging,
    settling,
  };
}
