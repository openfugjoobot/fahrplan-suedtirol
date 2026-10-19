"use client";

import type { MapStop } from "./toMapStops";

/** Hover-/Fokus-Popover einer Haltestelle mit den beiden Auswahl-Aktionen. */
export function StopPopover({
  stop,
  onSetStart,
  onSetTarget,
}: {
  stop: MapStop;
  onSetStart: (stop: MapStop) => void;
  onSetTarget: (stop: MapStop) => void;
}) {
  return (
    <div className="w-[240px] rounded-[var(--radius-field)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sheet)]">
      <p className="text-[14px] font-semibold text-[var(--ink)]">{stop.name}</p>
      {stop.place ? <p className="text-[12px] text-[var(--ink-muted)]">{stop.place}</p> : null}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => onSetStart(stop)}
          className="h-9 flex-1 rounded-[var(--radius-field)] border border-[var(--line)] text-[13px] text-[var(--ink)] hover:bg-[var(--brand-soft)]"
        >
          Als Start
        </button>
        <button
          type="button"
          onClick={() => onSetTarget(stop)}
          className="h-9 flex-1 rounded-[var(--radius-field)] bg-[var(--brand)] text-[13px] font-semibold text-white"
        >
          Als Ziel
        </button>
      </div>
    </div>
  );
}
