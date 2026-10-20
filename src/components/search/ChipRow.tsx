"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

/** So viele Pills stehen in der Zeile; danach kommt der Mehr-Button. */
export const CHIP_ROW_VISIBLE = 5;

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
    <span className="inline-flex min-w-0 max-w-full items-center rounded-[var(--radius-pill)] border border-[var(--line)]">
      <button
        type="button"
        onClick={onPick}
        title={title}
        className={cn(
          "inline-flex min-w-0 items-center gap-1.5 rounded-l-[var(--radius-pill)] py-1.5 pl-2.5 pr-1.5 text-[12px] hover:bg-[var(--brand-soft)]",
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
        className="grid shrink-0 place-items-center self-stretch rounded-r-[var(--radius-pill)] pl-1 pr-2 text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
      >
        <Icon name="x" size={13} />
      </button>
    </span>
  );
}

/**
 * Eine Zeile Pills, horizontal scrollbar. Ab dem sechsten Eintrag erscheint
 * ein Button mit den restlichen Punkten; ein Klick klappt die ganze Liste auf.
 */
export function ChipRow({
  children,
  count,
  expanded,
  onExpand,
  expandLabel,
}: {
  children: ReactNode;
  count: number;
  expanded: boolean;
  onExpand: () => void;
  expandLabel: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  // Erst nach dem Render messen; ResizeObserver deckt schmalere Karten ab.
  useEffect(() => {
    const node = scrollerRef.current;
    if (!node) return;
    const measure = () => setOverflowing(node.scrollWidth > node.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [children, count, expanded]);

  return (
    <div className="relative">
      <div
        ref={scrollerRef}
        className={cn(
          expanded
            ? "flex flex-wrap gap-1.5"
            : "flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:thin]",
        )}
      >
        {children}
      </div>

      {!expanded && (count > CHIP_ROW_VISIBLE || overflowing) && (
        <button
          type="button"
          aria-label={expandLabel}
          aria-expanded={false}
          onClick={onExpand}
          className="mt-1.5 inline-flex h-6 items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--line)] px-2 text-[11px] leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
        >
          <Icon name="sliders-horizontal" size={12} />
          alle {count}
        </button>
      )}
    </div>
  );
}
