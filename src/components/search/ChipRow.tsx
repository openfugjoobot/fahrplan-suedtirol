"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

/** Eine Pill: Klickfläche vorne, X hinten. */
export function Chip({
  label,
  title,
  onPick,
  onRemove,
  removeLabel,
  icon,
  dense = false,
}: {
  label: ReactNode;
  title?: string;
  onPick: () => void;
  onRemove: () => void;
  removeLabel: string;
  icon?: ReactNode;
  /** Kompakte Variante fuer die aufgeklappte Liste: mehr Pillen pro Zeile. */
  dense?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-auto min-w-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)]",
        dense ? "h-9" : "h-11 md:h-[30px]",
      )}
    >
      <button
        type="button"
        onClick={onPick}
        title={title}
        className={cn(
          "inline-flex h-full min-w-0 max-w-full items-center gap-1.5 rounded-l-[var(--radius-pill)] pr-1 text-xs text-[var(--ink)] transition-[background-color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)] active:scale-[0.98]",
          dense ? "pl-2" : "pl-2.5",
        )}
      >
        {icon}
        <span className="whitespace-nowrap">{label}</span>
      </button>
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className={cn(
          "grid h-full shrink-0 place-items-center rounded-r-[var(--radius-pill)] pl-1 text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)]",
          dense ? "pr-1.5" : "pr-2",
        )}
      >
        <Icon name="x" size={13} />
      </button>
    </span>
  );
}
