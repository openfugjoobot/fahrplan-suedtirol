"use client";

import type { RecentSearch } from "@/lib/storage";

interface HistoryChipsProps {
  history: RecentSearch[];
  onPick: (entry: RecentSearch) => void;
}

/**
 * Last searches as chips — the original shows them under the form so a
 * repeated trip is one tap away.
 */
export function HistoryChips({ history, onPick }: HistoryChipsProps) {
  if (history.length === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[4.25rem] z-10 px-4 md:inset-auto md:left-4 md:top-[26rem] md:w-[384px] md:p-0">
      <div className="pointer-events-auto rounded-[var(--radius-card)] bg-white/92 px-3 py-2.5 shadow-[var(--shadow-panel)]">
        <div className="mb-2 text-[11.5px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
          Zuletzt gesucht
        </div>
        <div className="flex flex-wrap gap-1.5">
          {history.slice(0, 4).map((entry) => (
            <button
              key={`${entry.from.id}-${entry.to.id}`}
              type="button"
              onClick={() => onPick(entry)}
              className="rounded-full border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs text-[var(--color-text-strong)] hover:border-[var(--color-brand)] hover:text-[var(--color-brand)]"
            >
              {entry.from.name.split(",")[0]} → {entry.to.name.split(",")[0]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
