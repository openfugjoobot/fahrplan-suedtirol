"use client";

import type { MapStop } from "./toMapStops";
import { Icon } from "@/components/ui/Icon";
import { motIcon, motKind, motColor } from "@/components/ui/mot";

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
      <p className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--ink)]">
        <Icon name={motIcon(motKind(stop.mot))} size={15} style={{ color: motColor(motKind(stop.mot)) }} />
        <span className="min-w-0 truncate">{stop.name}</span>
      </p>
      {stop.place ? <p className="text-[12px] text-[var(--ink-muted)]">{stop.place}</p> : null}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => onSetStart(stop)}
          className="flex h-9 flex-1 items-center justify-center gap-1 rounded-[var(--radius-field)] border border-[var(--line)] text-[13px] text-[var(--ink)] hover:bg-[var(--brand-soft)]"
        >
          <Icon name="map-pin" size={14} />
          Als Start
        </button>
        <button
          type="button"
          onClick={() => onSetTarget(stop)}
          className="flex h-9 flex-1 items-center justify-center gap-1 rounded-[var(--radius-field)] bg-[var(--brand)] text-[13px] font-semibold text-white"
        >
          <Icon name="arrow-right" size={14} />
          Als Ziel
        </button>
      </div>
    </div>
  );
}
