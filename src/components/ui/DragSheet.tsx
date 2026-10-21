"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Die drei Stufen des Bottom-Sheets, als Anteil der verfügbaren Höhe. */
export const SHEET_SNAP = { peek: 0.35, half: 0.62, full: 1 } as const;
export type SheetSnap = keyof typeof SHEET_SNAP;
const SNAP_ORDER: SheetSnap[] = ["peek", "half", "full"];

/** Für Tests exportiert: nächster Rastpunkt zu einem Höhenverhältnis. */
export const nearestForTest = nearestSnap;

function nearestSnap(ratio: number): SheetSnap {
  let best: SheetSnap = "half";
  let bestDelta = Infinity;
  for (const snap of SNAP_ORDER) {
    const delta = Math.abs(SHEET_SNAP[snap] - ratio);
    if (delta < bestDelta) {
      best = snap;
      bestDelta = delta;
    }
  }
  return best;
}

/**
 * Bottom-Sheet für Mobil mit drei Stufen (35 %, 62 %, 100 % der verfügbaren
 * Höhe). Die Stufe kommt von außen (`snap`) und wird NICHT gemerkt: jede Suche
 * startet bei „half", die Details bei „full", ein Kartenklick setzt beide auf
 * „peek". Der Griff ist nur noch eine Zierlinie (kein Umschalten mehr).
 *
 * Hinweis: Eine Ziehgeste war geplant, rastete aber beim Zurückziehen nicht
 * zuverlässig ein — deshalb feste Stufen statt Drag.
 */
export function DragSheet({
  children,
  className,
  snap,
  onSnapChange,
}: {
  children: ReactNode;
  className?: string;
  /** Stufe von außen — die einzige Quelle der Wahrheit. */
  snap: SheetSnap;
  /** Meldet die aktuelle Stufe (für Karten-Inset o. ä.). */
  onSnapChange?: (snap: SheetSnap) => void;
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
    >
      {/* Griff: reine Zierlinie, nur mobil sichtbar. */}
      <div
        aria-hidden
        className="flex h-4 shrink-0 items-center justify-center pt-1 md:hidden"
        data-testid="drag-handle"
      >
        <span className="h-1 w-10 rounded-full bg-[var(--line)]" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
    </div>
  );
}
