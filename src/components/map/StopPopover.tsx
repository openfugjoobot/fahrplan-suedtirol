"use client";

import type { MapStop } from "./toMapStops";
import { Icon } from "@/components/ui/Icon";
import { motIcon, motKind, motColor } from "@/components/ui/mot";

/**
 * Einziges Haltestellen-Popover: erscheint bei Hover, Fokus und Tipp.
 * Kompakt gehalten — Name, zwei Aktionen, keine Ortszeile (die steht in der
 * Suche, auf der Karte nimmt sie nur Platz weg).
 */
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
    <div className="w-[208px] rounded-[var(--radius-field)] bg-[var(--surface)] p-2 shadow-[var(--shadow-panel)]">
      <p className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight text-[var(--ink)]">
        <Icon name={motIcon(motKind(stop.mot))} size={13} style={{ color: motColor(motKind(stop.mot)) }} />
        <span className="min-w-0 truncate">{stop.name}</span>
      </p>
      <div className="mt-1.5 flex gap-1.5">
        <button
          type="button"
          onClick={() => onSetStart(stop)}
          aria-label={`${stop.name} als Start`}
          title="Als Start"
          className="grid h-7 w-8 shrink-0 place-items-center rounded-[var(--radius-badge)] border border-[var(--line)] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand-strong)]"
        >
          <Icon name="map-pin" size={13} />
        </button>
        <button
          type="button"
          onClick={() => onSetTarget(stop)}
          className="flex h-7 flex-1 items-center justify-center gap-1 rounded-[var(--radius-badge)] bg-[var(--brand)] text-[12px] font-semibold text-white"
        >
          <Icon name="arrow-right" size={12} />
          Als Ziel
        </button>
      </div>
    </div>
  );
}
