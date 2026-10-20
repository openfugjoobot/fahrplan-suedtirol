"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

/** So viele Pills stehen in der Zeile; danach kommt der Mehr-Button. */
export const CHIP_ROW_VISIBLE = 3;

/** Eine Pill: Klickfläche vorne, X hinten. */
export function Chip({
  label,
  title,
  onPick,
  onRemove,
  removeLabel,
  muted = true,
  icon,
}: {
  label: ReactNode;
  title?: string;
  onPick: () => void;
  onRemove: () => void;
  removeLabel: string;
  muted?: boolean;
  icon?: ReactNode;
}) {
  return (
    <span className="inline-flex h-[30px] w-full min-w-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)]">
      <button
        type="button"
        onClick={onPick}
        title={title}
        className={cn(
          "inline-flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-l-[var(--radius-pill)] pl-2.5 pr-1 text-[12px] hover:bg-[var(--brand-soft)]",
          muted ? "text-[var(--ink-muted)] hover:text-[var(--ink)]" : "text-[var(--ink)]",
        )}
      >
        {icon}
        <span className="truncate">{label}</span>
      </button>
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="grid h-full shrink-0 place-items-center rounded-r-[var(--radius-pill)] pl-1 pr-2 text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
      >
        <Icon name="x" size={13} />
      </button>
    </span>
  );
}

/**
 * Pills in zwei Zeilen: zugeklappt die ersten `limit` Einträge (je zwei pro
 * Zeile, gleiche Breite), darunter der Mehr-Button; ein Klick klappt alle auf.
 */
export function ChipRow({
  items,
  limit = CHIP_ROW_VISIBLE,
  expanded,
  onExpand,
  expandLabel,
}: {
  items: ReactNode[];
  limit?: number;
  expanded: boolean;
  onExpand: () => void;
  expandLabel: string;
}) {
  // Zwei Zeilen à zwei Pills: der Grid ergibt das automatisch (2 Spalten).
  const collapsed = items.slice(0, limit);
  const rest = items.length - collapsed.length;

  return (
    <div>
      <div className={cn("grid gap-1.5", expanded ? "grid-cols-1" : "grid-cols-2")}>
        {(expanded ? items : collapsed).map((item, index) => (
          <span key={index} className="min-w-0">
            {item}
          </span>
        ))}
      </div>
      {!expanded && rest > 0 && (
        <button
          type="button"
          aria-label={expandLabel}
          aria-expanded={false}
          onClick={onExpand}
          className="mt-1.5 inline-flex h-[30px] items-center rounded-[var(--radius-pill)] border border-[var(--line)] px-2.5 text-[12px] leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
        >
          …
        </button>
      )}
    </div>
  );
}
