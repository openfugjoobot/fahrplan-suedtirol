"use client";

import { useEffect, useState } from "react";
import type { SearchOptions } from "@/efa/endpoints/tripRequest";
import { cn } from "@/lib/cn";
import { ALL_MODES, type TransportMode } from "@/domain/transportModes";
import { Icon } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@/components/ui/Sheet";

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

  const [modes, setModes] = useState<TransportMode[]>(() => {
    try {
      const saved = localStorage.getItem("fahrplan:modes");
      if (saved) return JSON.parse(saved) as TransportMode[];
    } catch {}
    return [...ALL_MODES];
  });

  useEffect(() => {
    localStorage.setItem("fahrplan:modes", JSON.stringify(modes));
  }, [modes]);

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
      <Sheet
        role="dialog"
        ariaLabel="Filter"
        // Mobil: eigenes Bottom-Sheet, Desktop wie die übrigen Karten breit
        className="max-h-[85dvh] md:max-h-[var(--sheet-max-desktop)] md:w-[420px]"
      >
        <SheetHeader className="px-4 pt-3 pb-2.5">
          <h2 className="flex items-center gap-2 text-[17px] font-bold text-[var(--ink)]">
            <Icon name="filter" size={18} className="text-[var(--brand)]" />
            Filter
          </h2>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={onClose} aria-label="Schließen" className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]">
              <Icon name="x" size={18} />
            </button>
          </div>
        </SheetHeader>

        <SheetBody className="px-4 pb-5">
          <h3 className="mt-4 mb-2 text-sm font-bold text-[var(--ink)]">Verkehrsmittel</h3>
          <div className="flex flex-wrap gap-2">
            {ALL_MODES.map((mode) => (
              <button key={mode} type="button" className={chip(modes.includes(mode))} onClick={() => setModes(modes.includes(mode) ? modes.filter(m => m !== mode) : [...modes, mode])}>
                {mode === "train" ? "Zug" : mode === "bus" ? "Bus" : "Seil"}
              </button>
            ))}
          </div>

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
        </SheetBody>

        <SheetFooter className="flex justify-between gap-2 px-4 py-3">
          <button type="button" className="flex items-center gap-1.5 rounded-full border border-[var(--brand)] px-4 py-2 text-[13px] font-semibold text-[var(--brand)]" onClick={() => setDraft(DEFAULT_FILTERS)}>
            <Icon name="arrow-up-down" size={15} />
            zurücksetzen
          </button>
          <button
            type="button"
            className="rounded-full bg-[var(--brand)] px-5 py-2 text-[13px] font-semibold text-white"
            onClick={() => {
              onApply({ ...draft, modes });
              onClose();
            }}
          >
            Anwenden
          </button>
        </SheetFooter>
      </Sheet>
    </div>
  );
}
