"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Stop } from "@/domain/stop";
import type { SearchOptions } from "@/efa/endpoints/tripRequest";
import { StopCombobox } from "./StopCombobox";
import { FavoriteChips } from "./FavoriteChips";
import { Chip, ChipRow } from "./ChipRow";
import { FilterSheet, DEFAULT_FILTERS, activeFilterCount } from "./FilterSheet";
import { Icon, type IconName } from "@/components/ui/Icon";

import { storage } from "@/lib/storage";
import { cn } from "@/lib/cn";

export interface SearchFormValue {
  from: Stop | null;
  to: Stop | null;
  via: Stop | null;
  date: string;
  time: string;
  arrival: boolean;
  options: SearchOptions;
}

const MODES = [
  { id: "bus", label: "Bus", icon: "bus" },
  { id: "train", label: "Zug", icon: "train-front" },
  { id: "cable", label: "Seilbahn", icon: "cable-car" },
] as const satisfies ReadonlyArray<{ id: "train" | "bus" | "cable"; label: string; icon: IconName }>;

function nowParts() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

interface SearchSheetProps {
  /** Initialwerte; die Fläche hält ihren eigenen Zustand. */
  initial?: Partial<SearchFormValue>;
  onChange: (value: SearchFormValue) => void;
  onSubmit: (value: SearchFormValue) => void;
  /** Mobile: Maske auf eine Zeile reduziert (Kartenklick). */
  compact?: boolean;
  /** Mobile: reduzierter Zustand verlassen (Tipp auf die Zeile). */
  onExpand?: () => void;
}

/**
 * Suchkarte oben links. Ein einziger Auslöser: der Button.
 * Start/Ziel müssen gesetzt sein, sonst ist der Button gesperrt.
 */
export function SearchSheet({ initial, onChange, onSubmit, compact = false, onExpand }: SearchSheetProps) {
  const [from, setFrom] = useState<Stop | null>(initial?.from ?? null);
  const [to, setTo] = useState<Stop | null>(initial?.to ?? null);
  // Bewusst leer starten: Server und Client rendern identisch, die Uhrzeit
  // kommt erst nach dem Mounten dazu (sonst Hydration-Mismatch).
  const [date, setDate] = useState(initial?.date ?? "");
  const [time, setTime] = useState(initial?.time ?? "");
  const [timeReady, setTimeReady] = useState(Boolean(initial?.time));

  useEffect(() => {
    if (initial?.time) return;
    const now = nowParts();
    setDate((current) => current || now.date);
    setTime((current) => current || now.time);
    setTimeReady(true);
  }, [initial?.time]);
  const [arrival, setArrival] = useState(initial?.arrival ?? false);
  const [options, setOptions] = useState<SearchOptions>(initial?.options ?? DEFAULT_FILTERS);
  const [modes, setModes] = useState<Array<"train" | "bus" | "cable">>(["train", "bus", "cable"]);
  // Nach dem Mounten geöffnet, damit Datum/Zeit sichtbar sind (Client-only Inhalt).
  const [showWhen, setShowWhen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [history, setHistory] = useState<ReturnType<typeof storage.history>>([]);
  const [showAllHistory, setShowAllHistory] = useState(false);

  // Erst nach dem Mounten lesen — localStorage gibt es beim Server-Rendern nicht.
  useEffect(() => {
    setHistory(storage.history());
  }, []);

  const value: SearchFormValue = { from, to, via: null, date, time, arrival, options: { ...options, modes } };

  useEffect(() => {
    onChange(value);
  }, [from, to, date, time, arrival, options, modes]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = Boolean(from && to);

  const submit = useCallback(() => {
    if (!from || !to) return;
    setHistory(storage.pushHistory(from, to));
    onSubmit({ ...value, from, to });
  }, [from, to, date, time, arrival, options, modes]); // eslint-disable-line react-hooks/exhaustive-deps

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const toggleMode = (id: "train" | "bus" | "cable") => {
    setModes((current) =>
      current.includes(id)
        ? current.length > 1
          ? current.filter((mode) => mode !== id)
          : current
        : [...current, id],
    );
  };

  const filterCount = activeFilterCount({ ...options, modes });

  return (
    <>
      {showFilters && (
        <FilterSheet initial={options} onApply={setOptions} onClose={() => setShowFilters(false)} />
      )}

      {/*
        Positioniert die Karte selbst — außer der Parent hat sie schon in eine
        Spalte gelegt (Ergebnisliste darunter). Mobil bleibt sie oben im Bild.
      */}
      {/*
        Mobil + Kartenklick: nur eine Zeile „Start → Ziel" mit Lupe. Antippen
        holt die volle Maske zurück. Desktop bleibt unverändert.
      */}
      {compact && (
        <div className="absolute inset-x-0 top-0 z-20 p-2 md:hidden">
          <button
            type="button"
            onClick={onExpand}
            aria-label="Suche bearbeiten"
            className="flex w-full items-center gap-2 rounded-[var(--radius-sheet)] bg-[var(--surface)] px-3 py-2 text-left shadow-[var(--shadow-sheet)]"
          >
            <Icon name="search" size={18} className="shrink-0 text-[var(--brand)]" />
            <span className="min-w-0 flex-1 truncate text-[14px] text-[var(--ink)]">
              {from?.name ?? "Wo bist du?"}
              <span className="text-[var(--ink-muted)]"> → {to?.name ?? "Wohin?"}</span>
            </span>
          </button>
        </div>
      )}

      <div className={cn("absolute inset-x-0 top-0 z-20 flex justify-start p-2 md:static md:w-full md:p-0", compact && "hidden md:static md:flex")}>
        <form
          aria-label="Verbindungssuche"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="w-full rounded-[var(--radius-sheet)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sheet)] max-md:rounded-[var(--radius-sheet)]"
        >
          <div className="mb-3 flex items-center gap-2">
            <span className="font-[family-name:var(--font-display)] text-[17px] font-semibold text-[var(--ink)]">Verbindung</span>
          </div>

          <div className="flex flex-col gap-2">
            <StopCombobox
              label="Start"
              placeholder="Wo bist du?"
              value={from}
              onChange={setFrom}
            />

            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <StopCombobox label="Ziel" placeholder="Wohin?" value={to} onChange={setTo} />
              </div>
              <button
                type="button"
                onClick={swap}
                aria-label="Start und Ziel tauschen"
                className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-field)] border border-[var(--line)] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
              >
                <Icon name="arrow-up-down" size={18} />
              </button>
            </div>
          </div>

          <FavoriteChips
            onPick={(stop) => {
              if (!from) setFrom(stop);
              else setTo(stop);
            }}
          />

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {MODES.map((mode) => {
              const on = modes.includes(mode.id);
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleMode(mode.id)}
                  aria-label={mode.label}
                  title={mode.label}
                  className={
                    on
                      ? "grid size-9 place-items-center rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                      : "grid size-9 place-items-center rounded-[var(--radius-pill)] border border-[var(--line)] text-[var(--ink-muted)]"
                  }
                >
                  <Icon name={mode.icon} size={17} />
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowWhen((previous) => !previous)}
              aria-expanded={showWhen}
              aria-label="Abfahrtszeit wählen"
              className={
                timeReady && time
                  ? "ml-auto flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--brand-soft)] px-3 text-[13px] font-medium text-[var(--brand-strong)]"
                  : "ml-auto flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--line)] px-3 text-[13px] text-[var(--ink-muted)]"
              }
            >
              <Icon name="clock" size={16} />
              {timeReady && time ? time : "jetzt"}
            </button>
            <button
              type="button"
              onClick={() => setShowFilters(true)}
              aria-label={filterCount ? `Filter, ${filterCount} aktiv` : "Filter"}
              className="relative grid size-9 place-items-center rounded-[var(--radius-pill)] border border-[var(--line)] text-[var(--ink-muted)]"
            >
              <Icon name="filter" size={16} />
              {filterCount ? (
                <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-[var(--brand)] px-1 text-[10px] font-bold leading-4 text-white tabular">
                  {filterCount}
                </span>
              ) : null}
            </button>
          </div>

          {showWhen && (
            <div className="mt-2 grid grid-cols-[1fr_auto] items-center gap-2 rounded-[var(--radius-field)] bg-[var(--canvas)] p-2">
              <input
                type="date"
                aria-label="Datum"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="h-9 min-w-0 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
              />
              <input
                type="time"
                aria-label={arrival ? "Ankunftszeit" : "Abfahrtszeit"}
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className="h-9 w-28 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
              />
              <button
                type="button"
                aria-pressed={arrival}
                onClick={() => setArrival((previous) => !previous)}
                className={
                  arrival
                    ? "col-span-2 h-9 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-3 text-[13px] font-semibold text-[var(--brand-strong)]"
                    : "col-span-2 h-9 rounded-[var(--radius-pill)] border border-[var(--line)] px-3 text-[13px] text-[var(--ink-muted)]"
                }
              >
                {arrival ? "Ankunft" : "Ankunft statt Abfahrt"}
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={!ready}
            aria-disabled={!ready}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-field)] bg-[var(--brand)] text-[15px] font-bold text-white disabled:cursor-not-allowed disabled:bg-[var(--line)] disabled:text-[var(--ink-muted)]"
          >
            Verbindungen suchen
          </button>

          {history.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Zuletzt gesucht</p>
              <ChipRow
                limit={4}
                expanded={showAllHistory}
                onExpand={() => setShowAllHistory(true)}
                expandLabel={`alle ${history.length} zuletzt gesuchten Verbindungen anzeigen`}
                items={history.map((entry) => {
                  // Wie bei den Favoriten: Name mit Ort, so wie ihn das EFA liefert.
                  const caption = `${entry.from.name} → ${entry.to.name}`;
                  return (
                    <Chip
                      key={`${entry.from.id}-${entry.to.id}`}
                      label={caption}
                      title={caption}
                      onPick={() => {
                        setFrom(entry.from);
                        setTo(entry.to);
                        onSubmit({
                          from: entry.from,
                          to: entry.to,
                          via: null,
                          date,
                          time,
                          arrival,
                          options: { ...options, modes },
                        });
                      }}
                      removeLabel={`${caption} entfernen`}
                      onRemove={() => setHistory(storage.removeHistory(entry.from.id, entry.to.id))}
                    />
                  );
                })}
              />
            </div>
          )}
        </form>
      </div>
    </>
  );
}
