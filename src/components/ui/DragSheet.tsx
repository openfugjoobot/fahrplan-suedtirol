"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Die drei Stufen des Bottom-Sheets, als Anteil der verfügbaren Höhe. */
export const SHEET_SNAP = { peek: 0.35, half: 0.62, full: 1 } as const;
export type SheetSnap = keyof typeof SHEET_SNAP;
const SNAP_ORDER: SheetSnap[] = ["peek", "half", "full"];

/** Verfügbare Sheet-Höhe mobil: Fenster minus Topbar und Luft (wie globals). */
function availableHeight(): number {
  if (typeof window === "undefined") return 0;
  return Math.max(0, window.innerHeight - 52 - 56);
}

function nearestSnap(px: number): SheetSnap {
  const max = availableHeight() || 1;
  const ratio = px / max;
  return SNAP_ORDER.reduce((best, snap) =>
    Math.abs(SHEET_SNAP[snap] - ratio) < Math.abs(SHEET_SNAP[best] - ratio) ? snap : best,
  );
}

/**
 * Bottom-Sheet für Mobil mit drei Stufen (35 %, 62 %, 100 % der verfügbaren
 * Höhe).
 *
 * Die Stufe kommt normalerweise von außen (`snap`); der Griff lässt sich nun
 * zusätzlich ziehen. Während der Geste hängt die Höhe direkt am Finger, beim
 * Loslassen rastet sie in die nächste Stufe ein — und meldet das nach außen,
 * damit das Overlay dieselbe Stufe kennt.
 */
export function DragSheet({
  children,
  className,
  snap,
  onSnapChange,
  onInteract,
  onSnapSettled,
  handle = true,
}: {
  children: ReactNode;
  className?: string;
  /** Stufe von außen — die einzige Quelle der Wahrheit. */
  snap: SheetSnap;
  /** Meldet die aktuelle Stufe (für Karten-Inset o. ä.). */
  onSnapChange?: (snap: SheetSnap) => void;
  /**
   * Erste Interaktion im Inhalt. Gibt `true` zurück, wenn das Sheet dabei
   * aufgezogen wurde — dann wird der folgende Klick im Inhalt geschluckt.
   */
  onInteract?: () => boolean | void;
  /** Nutzer hat am Griff gezogen: neue Stufe nach dem Einrasten. */
  onSnapSettled?: (snap: SheetSnap) => void;
  /** Griff-Linie oben (nur wo sie gebraucht wird). */
  handle?: boolean;
}) {
  // Ein Tipp, der nur das Sheet aufzieht, darf im Inhalt nichts auslösen.
  const swallowClickRef = useRef(false);
  // Höhe während des Ziehens (px). null = keine Geste aktiv.
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const drag = useRef<{ startY: number; startHeight: number; target: HTMLElement } | null>(null);

  useEffect(() => {
    onSnapChange?.(snap);
  }, [snap, onSnapChange]);

  const dragging = dragHeight !== null;
  const height = dragging
    ? `${dragHeight}px`
    : `calc(var(--sheet-max-mobile) * ${SHEET_SNAP[snap]})`;

  // Pointer-Events am Griff: mousedown/touchstart deckt auch Browser ab, in
  // denen Pointer Events auf Leaflet-Overlays zickig sind. `setPointerCapture`
  // hält die Geste, wenn der Finger den Griff verlässt.
  function onHandlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    drag.current = {
      startY: event.clientY,
      startHeight: target.closest<HTMLElement>("[data-testid='drag-sheet']")?.getBoundingClientRect().height ?? 0,
      target,
    };
  }

  function onHandlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const max = availableHeight();
    const delta = drag.current.startY - event.clientY;
    const next = Math.min(max, Math.max(80, drag.current.startHeight + delta));
    setDragHeight(next);
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    drag.current.target.releasePointerCapture?.(event.pointerId);
    drag.current = null;
    const settled = dragHeight == null ? snap : nearestSnap(dragHeight);
    setDragHeight(null);
    if (settled !== snap) onSnapSettled?.(settled);
  }

  return (
    <div
      // Marker für die Overlay-Ebene: dieses Sheet fängt Klicks, alles andere
      // darüber bleibt für die Karte durchlässig.
      data-map-overlay=""
      className={cn(
        // Mobil: Bottom-Sheet mit Stufen, Desktop: unverändert (statisch im Layout)
        // `pointer-events-auto`: die Overlay-Ebene schaltet nur auf Klickdurchlass,
        // die Fläche selbst muss weiter bedienbar sein.
        "fp-sheet pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
        "md:static md:h-auto md:rounded-none md:bg-transparent md:shadow-none",
        className,
      )}
      style={{ height }}
      data-snap={snap}
      data-dragging={dragging ? "true" : undefined}
      data-testid="drag-sheet"
      // Interaktion an der Hülle abfangen: dort läuft jedes pointerdown durch,
      // egal welches Kind den Event sonst behandelt (Buttons, Zeilen, Scroller).
      onPointerDownCapture={(event) => {
        // Geste am Griff gehört dem Ziehen — nicht dem Aufziehen per Tipp.
        // Sonst würde jedes Anfassen des Griffs das Sheet auf „half“ heben und
        // die Ziehbewegung wäre schon nach dem ersten Pixel beendet.
        if ((event.target as HTMLElement).closest("[data-testid='drag-handle']")) return;
        // Aufziehen (peek -> half) ist eine eigene Geste: den folgenden Klick
        // im Inhalt schlucken, damit er nicht zusätzlich eine Zeile auswählt.
        const raised = onInteract?.() === true;
        swallowClickRef.current = raised;
        if (raised) window.setTimeout(() => (swallowClickRef.current = false), 400);
      }}
      onWheelCapture={() => onInteract?.()}
    >
      {/* Griff: Zierlinie, zugleich die Ziehfläche (nur mobil und nur wo gesetzt). */}
      {handle && (
        <div
          role="separator"
          aria-label="Sheet-Höhe ändern"
          aria-orientation="horizontal"
          className="flex h-5 shrink-0 cursor-grab touch-none items-center justify-center pt-1 active:cursor-grabbing md:hidden"
          data-testid="drag-handle"
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <span className="fp-sheet-handle h-1 w-10 rounded-full bg-[var(--line)]" />
        </div>
      )}
      {/*
        Erste Interaktion im Inhalt (Tippen oder Scrollen) meldet das Sheet nach
        außen. Capture-Phase, weil Knöpfe/Zeilen im Inhalt den pointerdown sonst
        selbst abfangen und das Sheet nichts merkt.
      */}
      <div
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
        onScrollCapture={onInteract}
        onClickCapture={(event) => {
          if (!swallowClickRef.current) return;
          swallowClickRef.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {children}
      </div>
    </div>
  );
}
