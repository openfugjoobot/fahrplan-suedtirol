"use client";

import { cn } from "@/lib/cn";

interface PillTabsProps<T extends string> {
  tabs: ReadonlyArray<{ id: T; label: string }>;
  active: T;
  onSelect: (id: T) => void;
  ariaLabel: string;
}

export function PillTabs<T extends string>({ tabs, active, onSelect, ariaLabel }: PillTabsProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="inline-flex rounded-full bg-white/75 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          type="button"
          aria-selected={tab.id === active}
          onClick={() => onSelect(tab.id)}
          className={cn(
            "rounded-full px-5 py-2 text-[15px] font-medium text-[var(--color-text-strong)]",
            tab.id === active && "bg-[var(--color-brand)] font-semibold text-white",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
