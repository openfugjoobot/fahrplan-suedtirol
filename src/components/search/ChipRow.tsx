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
  icon,
}: {
  label: ReactNode;
  title?: string;
  onPick: () => void;
  onRemove: () => void;
  removeLabel: string;
  icon?: ReactNode;
}) {
  return (
    <span className="inline-flex h-[30px] w-auto max-w-full shrink-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)]">
      <button
        type="button"
        onClick={onPick}
        title={title}
        className="inline-flex h-full min-w-0 max-w-full items-center gap-1.5 rounded-l-[var(--radius-pill)] pl-2.5 pr-1 text-[12px] text-[var(--ink)] hover:bg-[var(--brand-soft)]"
      >
        {icon}
        <span className="truncate">{label}</span>
      </button>
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="grid h-full shrink-0 place-items-center rounded-r-[var(--radius-pill)] pl-1 pr-2 text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
      >
        <Icon name="x" size={13} />
      </button>
    </span>
  );
}

/**
 * Pills fließen zeilenweise und brechen bei Bedarf um — jede so breit wie ihr
 * Inhalt. Ab `limit + 1` Einträgen ersetzt der `…`-Button den letzten Pill der
 * sichtbaren Zeilen; ein Klick klappt alle auf.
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
  const hasMore = !expanded && items.length > limit;
  // Eine Pill weniger, damit der `…`-Button in derselben Zeile Platz hat.
  const collapsed = items.slice(0, Math.max(0, limit - 1));
  const shown = expanded ? items : collapsed;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map((item, index) => (
        <span key={index} className="min-w-0 max-w-full">
          {item}
        </span>
      ))}
      {hasMore && (
        <button
          type="button"
          aria-label={expandLabel}
          aria-expanded={false}
          onClick={onExpand}
          className="inline-flex h-[30px] shrink-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] px-2.5 text-[12px] leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
        >
          …
        </button>
      )}
    </div>
  );
}
