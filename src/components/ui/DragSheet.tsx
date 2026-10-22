"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Zwei Stufen des Bottom-Sheets, als Anteil der verfügbaren Höhe.
 * `half` ist entfallen: entweder klein (Blick auf die Karte) oder ganz
 * (Inhalt lesen). Eine Zwischenstufe brauchte niemand mehr.
 */
export const SHEET_SNAP = { peek: 0.35, full: 1 } as const;
export type SheetSnap = keyof typeof SHEET_SNAP;
const SNAP_ORDER: SheetSnap[] = ["peek", "full"];

/**
 * Verfügbare Sheet-Höhe mobil: Fenster minus Topbar und minus der Höhe, die
 * die Suchmaske aktuell belegt (`--chrome-top`, gemessen in `TimetableApp`).
 * Voll aufgezogen endet das Sheet damit unter der Maske statt dahinter.
 */
function availableHeight(): number {
  if (typeof window === "undefined") return 0;
  const chrome = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--chrome-top"),
  );
  const top = Number.isFinite(chrome) && chrome > 0 ? chrome : 52 + 56;
  return Math.max(0, window.innerHeight - top - 8);
}

/**
 * Einrasten nach dem Ziehen: unter 62 % zurück auf peek, darüber ganz auf.
 * Mit nur zwei Stufen ist das ehrlicher als „nächstgelegene“ — man zieht
 * entweder kurz (Abbruch) oder ganz auf.
 */
function nearestSnap(px: number): SheetSnap {
  const max = availableHeight() || 1;
  return px / max >= 0.62 ? "full" : "peek";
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
  topOffset,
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
  /**
   * Höhe, die oben über dem Sheet liegt (mobil). Standard: die gemessene
   * Suchmaske. Ansichten ohne Maske (Meldungen) setzen 0 und öffnen bis
   * ganz nach oben.
   */
  topOffset?: number;
  /** Griff-Linie oben (nur wo sie gebraucht wird). */
  handle?: boolean;
}) {

  // Höhe während des Ziehens (px). null = keine Geste aktiv.
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const drag = useRef<{ startY: number; startHeight: number; target: HTMLElement } | null>(null);

  useEffect(() => {
    onSnapChange?.(snap);
  }, [snap, onSnapChange]);

  const dragging = dragHeight !== null;
  const height = dragging
    ? `${dragHeight}px`
    : snap === "full"
      ? topOffset === 0
        ? // Bis unter die Topbar — nicht darüber: dort liegt die Navigation.
          "calc(100dvh - var(--bar-height-mobile) - 8px)"
        : "var(--sheet-max-mobile-full)"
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
        // Gleiche Breite und Kanten wie die Suchkarte oben: 8 px Luft zum
        // Bildschirmrand, alle vier Ecken gerundet.
        "fp-sheet pointer-events-auto fixed inset-x-2 bottom-2 z-40 flex flex-col overflow-hidden rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
        "md:static md:inset-x-auto md:bottom-auto md:h-auto md:rounded-none md:bg-transparent md:shadow-none",
        className,
      )}
      style={{ height }}
      data-snap={snap}
      data-dragging={dragging ? "true" : undefined}
      data-testid="drag-sheet"
      // Interaktion an der Hülle abfangen: dort läuft jedes pointerdown durch,
      // egal welches Kind den Event sonst behandelt (Buttons, Zeilen, Scroller).
      onPointerDownCapture={(event) => {
        const target = event.target as HTMLElement;
        // Geste am Griff gehört dem Ziehen — nicht dem Aufziehen per Tipp.
        // Sonst würde jedes Anfassen des Griffs das Sheet auf „half“ heben und
        // die Ziehbewegung wäre schon nach dem ersten Pixel beendet.
        if (target.closest("[data-testid='drag-handle']")) return;
        /*
          Aufziehen aus dem Inhalt: jeder Tipp unterhalb des Kopfes zählt, nicht
          nur auf markierten Zeilen. Vorher brauchte es ein `[data-sheet-lift]` —
          ein Tipp zwischen zwei Zeilen oder auf eine Überschrift tat dann
          nichts. Der Kopf (Titel, X, Aktualisieren) bleibt ausgenommen, dort
          liegt nichts zum Öffnen. Markierte Zeilen ziehen weiterhin zuerst.
        */
        /*
          Zeilen mit eigener Aktion (`data-sheet-row`) ziehen nicht auf. Sonst
          öffnet der Tipp das Sheet und die Zeilenaktion setzt es im selben
          Moment auf peek zurück — man sieht ein kurzes Aufblitzen.
        */
        if (target.closest("[data-sheet-row]")) return;
        const inBody = !target.closest("[data-sheet-head]");
        if (!target.closest("[data-sheet-lift]") && !inBody) return;
        onInteract?.();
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
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden" onScrollCapture={onInteract}>
        {children}
      </div>
    </div>
  );
}
