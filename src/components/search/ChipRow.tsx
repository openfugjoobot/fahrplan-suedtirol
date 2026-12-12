"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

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
    <span className="inline-flex h-11 md:h-[30px] w-auto min-w-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)]">
      <button
        type="button"
        onClick={onPick}
        title={title}
        className="inline-flex h-full min-w-0 max-w-full items-center gap-1.5 rounded-l-[var(--radius-pill)] pl-2.5 pr-1 text-xs text-[var(--ink)] transition-[background-color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)] active:scale-[0.98]"
      >
        {icon}
        <span className="whitespace-nowrap">{label}</span>
      </button>
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="grid h-full shrink-0 place-items-center rounded-r-[var(--radius-pill)] pl-1 pr-2 text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)]"
      >
        <Icon name="x" size={13} />
      </button>
    </span>
  );
}
