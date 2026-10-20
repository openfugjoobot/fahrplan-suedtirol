"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Die drei Stufen des Bottom-Sheets, als Anteil der verfügbaren Höhe. */
export const SHEET_SNAP = { peek: 0.35, half: 0.62, full: 1 } as const;
export type SheetSnap = keyof typeof SHEET_SNAP;
const SNAP_ORDER: SheetSnap[] = ["peek", "half", "full"];

const STORAGE_KEY = "***";

/** Für Tests exportiert: nächster Rastpunkt zu einem Höhenverhältnis. */
export const nearestForTest = nearestSnap;

function readStoredSnap(): SheetSnap {
  if (typeof window === "undefined") return "half";
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw === "peek" || raw === "half" || raw === "full" ? raw : "half";
}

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
 * Bottom-Sheet für Mobil mit drei festen Stufen (35 %, 62 %, 100 % der
 * verfügbaren Höhe). Ein Tipp/Klick auf den Griff schaltet eine Stufe weiter
 * (peek → half → full → peek); die Stufe wird lokal gemerkt. Auf Desktop ist
 * das Verhalten unverändert (fester Rahmen, keine Stufen).
 *
 * Hinweis: Eine Ziehgeste war geplant, rastete aber beim Zurückziehen nicht
 * zuverlässig ein — deshalb bewusst Tap-Stufen statt Drag.
 */
export function DragSheet({
  children,
  className,
  forcedSnap,
  onSnapChange,
}: {
  children: ReactNode;
  className?: string;
  /** Von außen gesetzte Stufe (z. B. „peek" nach Kartenklick). */
  forcedSnap?: SheetSnap;
  /** Meldet jede Stufenänderung (für Karten-Inset o. ä.). */
  onSnapChange?: (snap: SheetSnap) => void;
}) {
  const [snap, setSnap] = useState<SheetSnap>("half");

  useEffect(() => {
    setSnap(readStoredSnap());
  }, []);

  // Externe Stufe übernehmen (z. B. Kartenklick -> peek).
  useEffect(() => {
    if (forcedSnap) setSnap(forcedSnap);
  }, [forcedSnap]);

  useEffect(() => {
    onSnapChange?.(snap);
  }, [snap, onSnapChange]);

  const cycle = useCallback(() => {
    setSnap((current) => {
      const next = SNAP_ORDER[(SNAP_ORDER.indexOf(current) + 1) % SNAP_ORDER.length];
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Private Mode: Stufe gilt nur für diese Sitzung.
      }
      return next;
    });
  }, []);

  const label: Record<SheetSnap, string> = {
    peek: "Sheet auf mittlere Höhe",
    half: "Sheet vergrößern",
    full: "Sheet auf halbe Höhe",
  };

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
      {/*
        Griff: dünne Linie, große Trefferfläche. Antippen wechselt die Stufe.
        Nur mobil sichtbar, damit Desktop-Sheets unverändert aussehen.
      */}
      <button
        type="button"
        onClick={cycle}
        aria-label={label[snap]}
        title={label[snap]}
        className="flex h-7 shrink-0 items-center justify-center md:hidden"
        data-testid="drag-handle"
      >
        <span className="h-1 w-10 rounded-full bg-[var(--line)]" />
      </button>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
    </div>
  );
}
