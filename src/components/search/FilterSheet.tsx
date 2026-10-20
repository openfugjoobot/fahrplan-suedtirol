"use client";

import { useEffect, useState } from "react";
import type { SearchOptions } from "@/efa/endpoints/tripRequest";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

export const DEFAULT_FILTERS: SearchOptions = {
  routeType: "leasttime",
  maxChanges: null,
  walkingSpeed: "normal",
  noStairs: false,
  noEscalators: false,
  noElevators: false,
  lowPlatformOnly: false,
  wheelchair: false,
  bikeTakeAlong: false,
  longDistance: false,
};

const ROUTE_TYPES = [
  { id: "leasttime", label: "schnellste" },
  { id: "leastinterchange", label: "wenig Umstiege" },
  { id: "leastwalking", label: "kurze Fußwege" },
  { id: "direct", label: "Direktverbindung" },
] as const;

const WALKING = [
  { id: "normal", label: "normal" },
  { id: "slow", label: "langsam" },
  { id: "fast", label: "schnell" },
] as const;

const IMPAIRMENTS = [
  { id: "noStairs", label: "mit Treppen und Stufen" },
  { id: "noEscalators", label: "Rolltreppen vermeiden" },
  { id: "noElevators", label: "Fahrstühle vermeiden" },
  { id: "lowPlatformOnly", label: "Niederflurbus" },
  { id: "wheelchair", label: "rollstuhlgerecht" },
  { id: "bikeTakeAlong", label: "mit Fahrradmitnahme" },
] as const;

export function activeFilterCount(filters: SearchOptions): number {
  let count = 0;
  if (filters.routeType && filters.routeType !== "leasttime") count += 1;
  if (filters.maxChanges != null) count += 1;
  if (filters.walkingSpeed && filters.walkingSpeed !== "normal") count += 1;
  for (const { id } of IMPAIRMENTS) if (filters[id]) count += 1;
  if (filters.longDistance) count += 1;
  return count;
}

interface FilterSheetProps {
  initial: SearchOptions;
  onApply: (filters: SearchOptions) => void;
  onClose: () => void;
}

export function FilterSheet({ initial, onApply, onClose }: FilterSheetProps) {
  const [draft, setDraft] = useState<SearchOptions>(initial);

  useEffect(() => setDraft(initial), [initial]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const chip = (on: boolean) =>
    cn(
      "rounded-full border px-3.5 py-1.5 text-sm",
      on
        ? "border-[var(--brand)] bg-[var(--brand)] font-semibold text-white"
        : "border-[var(--line)] bg-white text-[var(--ink)]",
    );

  return (
    <div className="absolute inset-0 z-50 flex bg-black/30" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Filter"
        className="flex w-[384px] max-w-full flex-col bg-white shadow-[var(--shadow-sheet)]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink)]">
            <Icon name="filter" size={18} className="text-[var(--brand)]" />
            Filter
          </h2>
          <button type="button" onClick={onClose} aria-label="Schließen" className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]">
            <Icon name="x" size={20} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 pb-5">
          <h3 className="mt-4 mb-2 text-sm font-bold text-[var(--ink)]">Verbindungsart</h3>
          <div className="flex flex-wrap gap-2">
            {ROUTE_TYPES.map((route) => (
              <button key={route.id} type="button" className={chip(draft.routeType === route.id)} onClick={() => setDraft({ ...draft, routeType: route.id })}>
                {route.label}
              </button>
            ))}
          </div>

          <h3 className="mt-4 mb-2 text-sm font-bold text-[var(--ink)]">Umstiege</h3>
          <div className="flex flex-wrap gap-2">
            {[null, 0, 1, 2].map((value) => (
              <button key={String(value)} type="button" className={chip(draft.maxChanges === value)} onClick={() => setDraft({ ...draft, maxChanges: value })}>
                {value === null ? "beliebig" : value === 0 ? "nur direkt" : `max. ${value}`}
              </button>
            ))}
          </div>

          <h3 className="mt-4 mb-2 text-sm font-bold text-[var(--ink)]">Fußweg-Geschwindigkeit</h3>
          <div className="flex flex-wrap gap-2">
            {WALKING.map((speed) => (
              <button key={speed.id} type="button" className={chip(draft.walkingSpeed === speed.id)} onClick={() => setDraft({ ...draft, walkingSpeed: speed.id })}>
                {speed.label}
              </button>
            ))}
          </div>

          <h3 className="mt-4 mb-2 text-sm font-bold text-[var(--ink)]">Barrierefreiheit</h3>
          <div className="flex flex-col gap-2.5">
            {IMPAIRMENTS.map((entry) => (
              <label key={entry.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--brand)]"
                  checked={Boolean(draft[entry.id])}
                  onChange={(event) => setDraft({ ...draft, [entry.id]: event.target.checked })}
                />
                {entry.label}
              </label>
            ))}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--brand)]"
                checked={Boolean(draft.longDistance)}
                onChange={(event) => setDraft({ ...draft, longDistance: event.target.checked })}
              />
              mit Fernverkehr
            </label>
          </div>
        </div>

        <footer className="flex justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
          <button type="button" className="flex items-center gap-1.5 rounded-full border border-[var(--brand)] px-5 py-2 font-semibold text-[var(--brand)]" onClick={() => setDraft(DEFAULT_FILTERS)}>
            <Icon name="arrow-up-down" size={15} />
            alle zurücksetzen
          </button>
          <button
            type="button"
            className="rounded-full bg-[var(--brand)] px-5 py-2 font-semibold text-white"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
          >
            Anwenden
          </button>
        </footer>
      </section>
    </div>
  );
}
