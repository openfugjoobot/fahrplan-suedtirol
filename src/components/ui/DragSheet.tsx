"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Die drei Stufen des Bottom-Sheets, als Anteil der verfügbaren Höhe. */
export const SHEET_SNAP = { peek: 0.35, half: 0.62, full: 1 } as const;
export type SheetSnap = keyof typeof SHEET_SNAP;

/**
 * Bottom-Sheet für Mobil mit drei festen Stufen (35 %, 62 %, 100 % der
 * verfügbaren Höhe). Die Stufe kommt von außen (`snap`) und wird nicht
 * gespeichert: nach einer Suche „half", ein Kartenklick „peek".
 * Der Griff ist eine Zierlinie; auf Desktop ist das Sheet statisch.
 */
export function DragSheet({
  children,
  className,
  snap,
  onSnapChange,
  onInteract,
  handle = true,
}: {
  children: ReactNode;
  className?: string;
  /** Stufe von außen — die einzige Quelle der Wahrheit. */
  snap: SheetSnap;
  /** Meldet die aktuelle Stufe (für Karten-Inset o. ä.). */
  onSnapChange?: (snap: SheetSnap) => void;
  /** Wird beim ersten Scrollen/Tippen im Inhalt gerufen (Sheet nach „full"). */
  onInteract?: () => void;
  /** Griff-Linie oben (nur wo sie gebraucht wird). */
  handle?: boolean;
}) {
  useEffect(() => {
    onSnapChange?.(snap);
  }, [snap, onSnapChange]);

  return (
    <div
      className={cn(
        // Mobil: Bottom-Sheet mit Stufen, Desktop: unverändert (statisch im Layout)
        "fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
        "md:static md:h-auto md:rounded-none md:bg-transparent md:shadow-none",
        className,
      )}
      style={{ height: `calc(var(--sheet-max-mobile) * ${SHEET_SNAP[snap]})` }}
      data-snap={snap}
      data-testid="drag-sheet"
      // Interaktion an der Hülle abfangen: dort läuft jedes pointerdown durch,
      // egal welches Kind den Event sonst behandelt (Buttons, Zeilen, Scroller).
      onPointerDownCapture={() => onInteract?.()}
      onWheelCapture={() => onInteract?.()}
    >
      {/* Griff: reine Zierlinie, nur mobil und nur wo gesetzt. */}
      {handle && (
      <div
        aria-hidden
        className="flex h-4 shrink-0 items-center justify-center pt-1 md:hidden"
        data-testid="drag-handle"
      >
        <span className="h-1 w-10 rounded-full bg-[var(--line)]" />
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
