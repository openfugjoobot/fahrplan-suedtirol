"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { SHEET_SNAP, nearestSnap, sheetDragLimit, type SheetSnap } from "@/lib/sheetGeometry";
import { DRAG_HANDLE_TESTID, DRAG_SHEET_TESTID, MAP_OVERLAY, SEL } from "@/lib/sheetMarkers";

/** Kleinste Höhe beim Ziehen — darunter ist das Blatt nicht mehr bedienbar. */
const MIN_SHEET_HEIGHT = 80;

/**
 * Ab dieser Geschwindigkeit rastet ein Wisch in Ziehrichtung ein, egal wie
 * weit er gekommen ist (px/ms). Gleiche Schwelle wie Sonner/Vaul.
 */
const VELOCITY_SNAP = 0.11;

/** Erst ab dieser Bewegung wird aus einem Tipp eine Zieh-Geste (px). */
const DRAG_THRESHOLD = 6;

/** Überwiegend waagerechte Geste: horizontale Leisten im Blatt sollen wischen. */
const HORIZONTAL_RATIO = 1.2;

/**
 * Elemente, auf denen ein Tipp seine eigene Aktion hat. Dort beginnt keine
 * Zieh-Geste — Knöpfe, Links, Eingabefelder und Zeilen mit eigener Aktion
 * bleiben vollständig bedienbar.
 */
const INTERACTIVE_SELECTOR = [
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
  "[role='menuitem']",
  "[role='option']",
  "[data-sheet-row]",
  "[data-no-sheet-drag]",
].join(", ");

type DragMode = "pending" | "sheet" | "cancelled";

interface DragState {
  startX: number;
  startY: number;
  startHeight: number;
  /** Zuletzt berechnete Höhe — ohne den rAF-Umweg, damit das Einrasten stimmt. */
  current: number;
  lastY: number;
  lastTime: number;
  /** px/ms, positiv = nach oben gezogen (Blatt wächst). */
  velocity: number;
  bewegt: boolean;
  pending: number | null;
  frame: number | null;
  mode: DragMode;
  fromHandle: boolean;
  pointerId: number | null;
  touchId: number | null;
  /** Element mit Pointer-Capture (nicht das Blatt): so bleibt ein Tipp ein Klick. */
  captureTarget: Element | null;
  scroller: HTMLElement | null;
  scrollable: boolean;
}

function elementOf(target: EventTarget | null): Element | null {
  return target instanceof Element
    ? target
    : target && typeof (target as Node).parentElement !== "undefined"
      ? (target as Node).parentElement
      : null;
}

/**
 * Darf auf diesem Ziel eine Zieh-Geste beginnen?
 *
 * Bedienelemente sind ausgenommen — ausser sie sind ausdruecklich als
 * Ziehflaeche markiert (`data-sheet-drag`, z. B. der Meldungs-Streifen im
 * Detail): dort zieht die Geste das Blatt, ein Tipp schaltet weiter um.
 */
function dragStartAllowed(target: EventTarget | null): boolean {
  const el = elementOf(target);
  if (!el) return false;
  const interactive = el.closest(INTERACTIVE_SELECTOR);
  if (!interactive) return true;
  return interactive.hasAttribute("data-sheet-drag");
}

function interactiveTarget(target: EventTarget | null): boolean {
  const el = elementOf(target);
  return Boolean(el?.closest(INTERACTIVE_SELECTOR));
}

/**
 * Bottom-Sheet für Mobil mit zwei Stufen: klein (`peek`, 35 % der verfügbaren
 * Höhe) oder ganz (`full`, 100 %).
 *
 * Die ganze Fläche lässt sich nach oben oder unten ziehen — nicht mehr nur die
 * Lasche. Ein Tipp auf Inhalt hebt das Blatt nicht mehr schlagartig an: die
 * Höhe folgt dem Finger, und erst nach dem Loslassen (bzw. über einen Wisch)
 * rastet es ein. Knöpfe, Links und Eingabefelder bleiben ausgenommen und
 * behalten ihre normale Tipp-Aktion.
 *
 * Gescrollt wird im Inhalt erst, wenn das Blatt auf `full` steht; auf `peek`
 * zieht jede senkrechte Geste das Blatt.
 */
export function DragSheet({
  children,
  className,
  snap,
  onSnapChange,
  onSnapSettled,
  onSheetTouch,
  handle = true,
  noMask = false,
}: {
  children: ReactNode;
  className?: string;
  /** Stufe von außen — die einzige Quelle der Wahrheit. */
  snap: SheetSnap;
  /** Meldet die aktuelle Stufe (für Karten-Inset o. ä.). */
  onSnapChange?: (snap: SheetSnap) => void;
  /** Nutzer hat gezogen: neue Stufe nach dem Einrasten. */
  onSnapSettled?: (snap: SheetSnap) => void;
  /** Das Blatt wurde beruehrt oder gescrollt — Aufrufer kann die Suchkarte schliessen. */
  onSheetTouch?: () => void;
  /** Griff-Linie oben (nur wo sie gebraucht wird). */
  handle?: boolean;
  /**
   * Flaeche ohne Suchmaske (Meldungen): bei `full` bis unter die Kopfzeile,
   * nicht bis unter die Maske. Ohne das rechnete die Hoehe weiter mit
   * `--chrome-top` und liess oben 40 % des Bildschirms leer.
   */
  noMask?: boolean;
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);

  // Höhe während des Ziehens (px). null = keine Geste aktiv.
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const drag = useRef<DragState | null>(null);

  /* Aktuelle Werte für die nativen Listener (werden einmal angehängt). */
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const settledRef = useRef(onSnapSettled);
  settledRef.current = onSnapSettled;
  /** Nach einer echten Zieh-Geste den nachlaufenden Klick schlucken. */
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onSnapChange?.(snap);
  }, [snap, onSnapChange]);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;

    const canStart = (target: EventTarget | null) => {
      if (drag.current) return false;
      return dragStartAllowed(target);
    };

    const startDrag = (
      target: Element,
      clientX: number,
      clientY: number,
      ids: { pointerId: number | null; touchId: number | null },
    ): boolean => {
      const rect = el.getBoundingClientRect();
      const scroller = target.closest<HTMLElement>(SEL.sheetBody);
      const scrollable = Boolean(scroller && scroller.scrollHeight > scroller.clientHeight + 1);

      /*
        Auf `full` mit scrollbarem Inhalt, der nicht ganz oben steht: die
        Geste gehört dem Scrollen, nicht dem Blatt.
      */
      if (
        snapRef.current === "full" &&
        scroller &&
        scrollable &&
        scroller.scrollTop > 1
      ) {
        return false;
      }

      drag.current = {
        startX: clientX,
        startY: clientY,
        startHeight: rect.height,
        current: rect.height,
        lastY: clientY,
        lastTime: performance.now(),
        velocity: 0,
        bewegt: false,
        pending: null,
        frame: null,
        mode: "pending",
        fromHandle: Boolean(target.closest(SEL.dragHandle)),
        pointerId: ids.pointerId,
        touchId: ids.touchId,
        captureTarget: ids.pointerId != null ? target : null,
        scroller: scroller ?? null,
        scrollable,
      };
      return true;
    };

    const cancelDrag = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      if (d.frame !== null) cancelAnimationFrame(d.frame);
      if (d.pointerId != null) d.captureTarget?.releasePointerCapture?.(d.pointerId);
      setDragHeight(null);
    };

    const moveDrag = (
      clientX: number,
      clientY: number,
      prevent: () => void,
    ) => {
      const d = drag.current;
      if (!d || d.mode === "cancelled") return;

      const dx = clientX - d.startX;
      const dy = clientY - d.startY;

      if (d.mode === "pending") {
        if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;

        // Waagerechte Geste (z. B. Chips-Leiste): dem Inhalt überlassen.
        if (Math.abs(dx) > Math.abs(dy) * HORIZONTAL_RATIO) {
          d.mode = "cancelled";
          return;
        }

        /*
          Auf `full` in einem scrollbaren Inhalt: nach oben gleitet der Inhalt
          (natives Scrollen), nach unten am oberen Rand zieht es das Blatt zu.
        */
        if (d.scroller && d.scrollable && snapRef.current === "full" && dy < 0) {
          d.mode = "cancelled";
          return;
        }

        d.mode = "sheet";
        // Ab hier gehört die Geste dem Blatt: natives Scrollen verhindern.
        prevent();
      } else {
        prevent();
      }

      const now = performance.now();
      const dt = Math.max(1, now - d.lastTime);
      d.velocity = (d.lastY - clientY) / dt;
      d.lastY = clientY;
      d.lastTime = now;

      if (Math.abs(dy) > 4) d.bewegt = true;

      /*
        Über die Grenzen hinaus mit Widerstand statt harter Klemme: der Finger
        läuft weiter, das Blatt folgt gedämpft und höchstens 28 px mit. Beim
        Loslassen rastet es zurück — eine unsichtbare Wand fühlt sich kaputt an.
      */
      const max = sheetDragLimit();
      const raw = d.startHeight + (d.startY - clientY);
      const next =
        raw > max
          ? max + Math.min(28, (raw - max) * 0.25)
          : raw < MIN_SHEET_HEIGHT
            ? MIN_SHEET_HEIGHT - Math.min(28, (MIN_SHEET_HEIGHT - raw) * 0.25)
            : raw;

      d.current = next;
      d.pending = next;

      /*
        Ein React-Render pro `pointermove`/`touchmove` ist bei 120–240 Hz
        Layout-Arbeit pro Event. rAF sammelt alles ein, was in einem Frame
        ankommt, und schreibt die Höhe einmal.
      */
      if (d.frame === null) {
        d.frame = requestAnimationFrame(() => {
          const aktiv = drag.current;
          if (!aktiv) return;
          aktiv.frame = null;
          if (aktiv.pending != null) setDragHeight(aktiv.pending);
        });
      }
    };

    const finishDrag = (abgebrochen: boolean) => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      if (d.frame !== null) cancelAnimationFrame(d.frame);
      if (d.pointerId != null) d.captureTarget?.releasePointerCapture?.(d.pointerId);
      setDragHeight(null);

      if (abgebrochen) return;

      /*
        Ein TIPP auf die Lasche (keine Bewegung) schaltet zwischen den Stufen.
        Ein Tipp irgendwo sonst hebt nichts mehr schlagartig an — genau das
        wirkte wie ein Sprung.
      */
      if (d.mode === "pending") {
        if (d.fromHandle) {
          settledRef.current?.(snapRef.current === "full" ? "peek" : "full");
        }
        return;
      }

      if (d.mode === "cancelled") return;

      if (d.bewegt) {
        suppressClickRef.current = true;
        if (suppressTimerRef.current != null) window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          suppressTimerRef.current = null;
        }, 250);
      }

      /*
        Ein Wisch zählt über die Geschwindigkeit, nicht über die Strecke: ein
        kurzer, schneller Flick muss einrasten. 0,11 px/ms ist die Schwelle, die
        Sonner und Vaul für Momentum-Dismiss nutzen. Wer den Finger vor dem
        Loslassen stehen lässt, hat keinen Schwung mehr — dann entscheidet die
        Strecke (62 % der Zieh-Obergrenze, siehe `sheetSnap`).
      */
      const steht = performance.now() - d.lastTime > 80;
      const schnell = !steht && Math.abs(d.velocity) >= VELOCITY_SNAP;
      const ziel: SheetSnap = schnell
        ? d.velocity > 0
          ? "full"
          : "peek"
        : nearestSnap(d.current);

      if (ziel !== snapRef.current) settledRef.current?.(ziel);
    };

    /* --- Maus/Stift: Pointer Events -------------------------------------- */
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      const target = event.target as Element | null;
      if (!target || !canStart(target)) return;
      if (
        startDrag(target, event.clientX, event.clientY, {
          pointerId: event.pointerId,
          touchId: null,
        })
      ) {
        target.setPointerCapture?.(event.pointerId);
        /*
          Textauswahl und natives Drag-and-Drop verhindern — sonst schickt
          der Browser mitten in der Zieh-Geste ein `pointercancel`.
          Auf Knöpfen mit eigener Aktion (Meldungs-Streifen) NICHT: dort muss
          der Klick nach einem Tipp erhalten bleiben; erst eine echte Zieh-Geste
          schluckt ihn.
        */
        if (!interactiveTarget(target) && event.cancelable) event.preventDefault();
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const d = drag.current;
      if (!d || d.pointerId !== event.pointerId) return;
      moveDrag(event.clientX, event.clientY, () => {
        if (event.cancelable) event.preventDefault();
      });
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const d = drag.current;
      if (!d || d.pointerId !== event.pointerId) return;
      finishDrag(false);
    };

    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const d = drag.current;
      if (!d || d.pointerId !== event.pointerId) return;
      finishDrag(true);
    };

    /* --- Touch: eigene Events, damit `preventDefault` vor dem Scrollen greift --- */
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const target = event.target as Element | null;
      if (!target || !canStart(target)) return;
      const touch = event.touches[0];
      if (!touch) return;
      startDrag(target, touch.clientX, touch.clientY, {
        pointerId: null,
        touchId: touch.identifier,
      });
    };

    const onTouchMove = (event: TouchEvent) => {
      const d = drag.current;
      if (!d || d.touchId == null) return;
      const touch = [...event.touches].find((item) => item.identifier === d.touchId);
      if (!touch) return;
      moveDrag(touch.clientX, touch.clientY, () => {
        if (event.cancelable) event.preventDefault();
      });
    };

    const onTouchEnd = (event: TouchEvent) => {
      const d = drag.current;
      if (!d || d.touchId == null) return;
      const ended = [...event.changedTouches].some((item) => item.identifier === d.touchId);
      if (!ended) return;
      finishDrag(false);
    };

    const onTouchCancel = (event: TouchEvent) => {
      const d = drag.current;
      if (!d || d.touchId == null) return;
      const ended = [...event.changedTouches].some((item) => item.identifier === d.touchId);
      if (!ended) return;
      finishDrag(true);
    };

    /* Nach einer Zieh-Geste soll kein Klick auf darunterliegende Ziele durchgehen. */
    const onClickCapture = (event: MouseEvent) => {
      if (!suppressClickRef.current) return;
      suppressClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerCancel);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchCancel);
    el.addEventListener("click", onClickCapture, true);

    return () => {
      cancelDrag();
      if (suppressTimerRef.current != null) window.clearTimeout(suppressTimerRef.current);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerCancel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove, true);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchCancel);
      el.removeEventListener("click", onClickCapture, true);
    };
  }, []);

  const dragging = dragHeight !== null;
  const height = dragging
    ? `${dragHeight}px`
    : snap === "full"
      ? /*
          Bis unter die Suchmaske, nicht bis unter die Topbar: `--chrome-top`
          ist die in TimetableApp gemessene Unterkante von Topbar plus Maske.
          Fehlt der Wert (Desktop, erste Messung), gilt der Fallback aus
          Topbarhoehe und Maske — vorher stand hier nur `--bar-height-mobile`,
          damit deckte das Blatt die Suchmaske zu.
        */
        noMask
          ? "calc(100dvh - var(--bar-height-mobile) - var(--banner-h, 0px) - 16px)"
          : "calc(100dvh - var(--chrome-top, calc(var(--bar-height-mobile) + 56px)) - 8px)"
      : `calc(var(--sheet-max-mobile) * ${SHEET_SNAP[snap]})`;

  return (
    <div
      ref={sheetRef}
      // Marker für die Overlay-Ebene: dieses Sheet fängt Klicks, alles andere
      // darüber bleibt für die Karte durchlässig.
      {...{ [MAP_OVERLAY]: "" }}
      className={cn(
        /*
          `z-30`: alle Blätter liegen in einer Ebene. Es gibt keine eigene
          Maske mehr — früher lag hier ein `Overlay` bei `z-40`, und einzelne
          Aufrufstellen hoben ihr Blatt mit `!z-50` darüber. Das ist entfallen,
          damit jedes DragSheet gleich stapelt.
        */
        "fp-sheet pointer-events-auto fixed inset-x-2 bottom-2 z-30 flex flex-col overflow-hidden rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
        /*
          Desktop: statisch im Spaltenfluss. `md:w-full` + `md:min-w-0`:
          die Breite kommt vom Container, die Huelle darf schrumpfen —
          sonst zwang ihre Min-Content-Breite die Karte breiter als die
          Spalte (abgeschnittene Preise bei schmalen Fenstern, 07.12.).
        */
        "md:static md:inset-x-auto md:bottom-auto md:h-auto md:w-full md:min-w-0 md:rounded-none md:bg-transparent md:shadow-none",
        className,
      )}
      style={{ height }}
      data-snap={snap}
      data-dragging={dragging ? "true" : undefined}
      data-testid={DRAG_SHEET_TESTID}
      onPointerDownCapture={() => onSheetTouch?.()}
      onWheelCapture={() => onSheetTouch?.()}
    >
      {/* Griff: Zierlinie, zugleich die sichtbare Einladung zum Ziehen.
          Rein dekorativ — Ziehen ist eine Zeigergeste, und der Blattinhalt ist
          unabhängig von der Höhe erreichbar (der Scroller bleibt im DOM).
          Vorher stand hier `role="separator"`; das verspricht eine
          Tastaturbedienung, die es nicht gibt. */}
      {handle && (
        <div
          aria-hidden="true"
          className="flex h-5 shrink-0 cursor-grab touch-none select-none items-center justify-center pt-1 active:cursor-grabbing md:hidden"
          data-testid={DRAG_HANDLE_TESTID}
        >
          <span className="fp-sheet-handle h-1 w-10 rounded-full bg-[var(--line)]" />
        </div>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>
    </div>
  );
}
