"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Stop } from "@/domain/stop";
import type { SearchOptions } from "@/efa/endpoints/tripRequest";
import { StopCombobox } from "./StopCombobox";
import { FilterSheet, DEFAULT_FILTERS, activeFilterCount } from "./FilterSheet";
import { HistoryChips } from "./HistoryChips";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { storage } from "@/lib/storage";

const MODES = [
  { id: "train", icon: "mot-train", label: "Zug" },
  { id: "bus", icon: "mot-bus", label: "Bus" },
  { id: "cable", icon: "mot-cableway", label: "Seilbahn" },
] as const;

export interface SearchFormValue {
  from: Stop | null;
  to: Stop | null;
  via: Stop | null;
  date: string;
  time: string;
  arrival: boolean;
  options: SearchOptions;
}

function nowParts() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

interface SearchPanelProps {
  onChange: (value: SearchFormValue) => void;
  onSearch: (value: SearchFormValue) => void;
}

/**
 * Search form of the original: no submit button — the search starts as soon
 * as both endpoints exist. Fields sit on a sheet that lifts above the mobile
 * keyboard.
 */
export function SearchPanel({ onChange, onSearch }: SearchPanelProps) {
  const initial = useMemo(nowParts, []);
  const [from, setFrom] = useState<Stop | null>(null);
  const [to, setTo] = useState<Stop | null>(null);
  const [via, setVia] = useState<Stop | null>(null);
  const [showVia, setShowVia] = useState(false);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [arrival, setArrival] = useState(false);
  const [showWhen, setShowWhen] = useState(false);
  const [options, setOptions] = useState<SearchOptions>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [modes, setModes] = useState<Array<"train" | "bus" | "cable">>(["train", "bus", "cable"]);
  const [history, setHistory] = useState(() => storage.history());
  const cardRef = useRef<HTMLDivElement>(null);

  const value: SearchFormValue = {
    from,
    to,
    via,
    date,
    time,
    arrival,
    options: { ...options, modes },
  };

  useEffect(() => onChange(value), [from, to, via, date, time, arrival, options, modes]); // eslint-disable-line react-hooks/exhaustive-deps

  // the original searches on destination pick, never on origin alone
  const lastSearched = useRef<string | null>(null);
  useEffect(() => {
    if (!from || !to) return;
    const signature = `${from.id}|${to.id}|${via?.id ?? ""}|${date}|${time}|${arrival}|${JSON.stringify(options)}|${modes.join(",")}`;
    if (lastSearched.current === signature) return;
    lastSearched.current = signature;
    setHistory(storage.pushHistory(from, to));
    onSearch(value);
  }, [from, to, via, date, time, arrival, options, modes]); // eslint-disable-line react-hooks/exhaustive-deps

  const liftForKeyboard = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 720px)").matches) return;
    window.setTimeout(() => cardRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 250);
  }, []);

  const filterCount = activeFilterCount({ ...options, modes });

  return (
    <>
      {showFilters && (
        <FilterSheet initial={options} onApply={(next) => setOptions(next)} onClose={() => setShowFilters(false)} />
      )}

      <div className="absolute inset-x-0 top-0 z-20 flex justify-start p-4 md:inset-auto md:left-4 md:top-5 md:w-[384px] md:p-0">
        <div
          ref={cardRef}
          id="search-sheet"
          className={cn(
            "w-full bg-white/95 p-4 shadow-[var(--shadow-panel)] backdrop-blur md:rounded-[var(--radius-card)]",
            "max-md:focus-within:fixed max-md:focus-within:inset-x-0 max-md:focus-within:top-0 max-md:focus-within:z-40 max-md:focus-within:h-[min(78vh,100%)] max-md:focus-within:overflow-y-auto",
          )}
        >
          <div className="mb-3 flex justify-center md:hidden">
            <span className="h-1 w-11 rounded-full bg-[var(--color-border)]" />
          </div>

          <div className="mb-3 flex gap-1 rounded-full bg-white/75 p-1">
            <button type="button" className="flex-1 rounded-full bg-[var(--color-brand)] px-4 py-1.5 text-[15px] font-semibold text-white">
              Verbindung
            </button>
            <button
              type="button"
              className="flex-1 rounded-full px-4 py-1.5 text-[15px] font-medium text-[var(--color-text-strong)]"
              onClick={() => document.dispatchEvent(new CustomEvent("sta:open-departures"))}
            >
              Abfahrten
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <StopCombobox
              label="Startpunkt"
              placeholder="Gib deinen Startpunkt an"
              value={from}
              onChange={setFrom}
              onFocusField={liftForKeyboard}
            />

            {from && (
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <StopCombobox
                    label="Ziel"
                    placeholder="Wo möchtest du hin?"
                    value={to}
                    onChange={setTo}
                    onFocusField={liftForKeyboard}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowVia((previous) => !previous);
                    if (showVia) setVia(null);
                  }}
                  aria-label={showVia ? "Zwischenhalt entfernen" : "Zwischenhalt hinzufügen"}
                  className="mt-0.5 grid size-11 place-items-center rounded-full border-2 border-[var(--color-magenta)]"
                >
                  <Icon name={showVia ? "minus" : "plus"} size={16} />
                </button>
              </div>
            )}

            {showVia && (
              <div className="pl-6">
                <StopCombobox
                  label="Zwischenhalt"
                  placeholder="Zwischenhalt (optional)"
                  value={via}
                  onChange={setVia}
                  onFocusField={liftForKeyboard}
                />
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2 text-[15px] font-semibold text-[var(--color-text-strong)]">
            <span>Wann:</span>
            <button type="button" className="font-semibold text-[var(--color-magenta)]" onClick={() => setShowWhen((previous) => !previous)}>
              {arrival ? "jetzt ankommen" : "jetzt abfahren"}
            </button>
            <label className="ml-auto flex items-center gap-1.5 text-xs font-normal text-[var(--color-text-muted)]">
              <input type="checkbox" checked={arrival} onChange={(event) => setArrival(event.target.checked)} />
              Ankunft
            </label>
          </div>

          {showWhen && (
            <div className="mt-2 flex gap-2">
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="flex-1 rounded-lg border border-[var(--color-border)] px-2 py-1.5 text-sm" />
              <input type="time" value={time} onChange={(event) => setTime(event.target.value)} className="w-28 rounded-lg border border-[var(--color-border)] px-2 py-1.5 text-sm" />
            </div>
          )}

          <div className="mt-3 border-t border-[var(--line)] pt-3">
            <div className="mb-2 text-[15px] font-semibold text-[var(--color-text-strong)]">Verkehrsmittel:</div>
            <div className="flex items-center gap-2">
              {MODES.map((mode) => {
                const on = modes.includes(mode.id);
                return (
                  <button
                    key={mode.id}
                    type="button"
                    title={mode.label}
                    aria-pressed={on}
                    className={cn(
                      "grid size-11 place-items-center rounded-full border bg-white",
                      on ? "border-[var(--color-brand)] bg-[var(--brand-soft)]" : "border-[var(--color-border)]",
                    )}
                    onClick={() =>
                      setModes((current) =>
                        current.includes(mode.id) ? current.filter((m) => m !== mode.id) : [...current, mode.id],
                      )
                    }
                  >
                    <Icon name={mode.icon} size={30} />
                  </button>
                );
              })}
              <button
                type="button"
                title="Filter"
                onClick={() => setShowFilters(true)}
                className={cn(
                  "relative ml-auto grid size-11 place-items-center rounded-full border bg-white",
                  filterCount > 0 ? "border-[var(--color-brand)]" : "border-[var(--color-border)]",
                )}
              >
                <Icon name="filter-funnel" size={15} />
                {filterCount > 0 && (
                  <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[var(--color-magenta)] text-[10px] font-bold text-white">
                    {filterCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <HistoryChips
        history={history}
        onPick={(entry) => {
          setFrom(entry.from);
          setTo(entry.to);
          setVia(null);
        }}
      />
    </>
  );
}
