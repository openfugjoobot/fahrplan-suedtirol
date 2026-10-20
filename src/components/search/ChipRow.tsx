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
 * Eine Zeile Pills. Zugeklappt stehen links die ersten `limit` Einträge auf
 * gleicher Breite, rechts daneben der Mehr-Button mit den restlichen Punkten;
 * ein Klick klappt die ganze Liste auf.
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
  const collapsed = items.slice(0, limit);
  const rest = items.length - collapsed.length;

  return (
    <div className={cn("flex", expanded ? "flex-wrap gap-1.5" : "flex-nowrap gap-1.5")}>
      {(expanded ? items : collapsed).map((item, index) => (
        <span key={index} className={expanded ? "max-w-full shrink-0" : "min-w-0 flex-1 basis-0"}>
          {item}
        </span>
      ))}
      {!expanded && rest > 0 && (
        <button
          type="button"
          aria-label={expandLabel}
          aria-expanded={false}
          onClick={onExpand}
          className="inline-flex h-[30px] shrink-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)] px-2.5 text-[12px] leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
        >
          …
        </button>
      )}
    </div>
  );
}
