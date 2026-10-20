"use client";

import type { Connection } from "@/domain/connection";
import { ConnectionRow } from "./ConnectionRow";
import { StatePanel } from "@/components/ui/StatePanel";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

interface ConnectionListProps {
  origin: string | null;
  destination: string | null;
  connections: Connection[];
  selectedIndex: number | null;
  onSelect: (connection: Connection, index: number) => void;
  /** Schließt die Ergebnisfläche (X in der Kopfzeile). */
  onNewSearch: () => void;
  onRefresh: () => void;
  onPage: (direction: "prev" | "next") => void;
  paging: boolean;
  isLoading?: boolean;
  /** Volle Breite der übergeordneten Spalte statt schmaler Eigenbreite. */
  fullWidth?: boolean;
  error?: Error | null;
  onRetry?: () => void;
}

/** Ergebnisfläche: Liste, Paging und die drei Zustände. */
export function ConnectionList({
  origin,
  destination,
  connections,
  selectedIndex,
  onSelect,
  onNewSearch,
  onRefresh,
  onPage,
  paging,
  isLoading = false,
  fullWidth = false,
  error = null,
  onRetry,
}: ConnectionListProps) {
  return (
    <div
      className={cn(
        "flex max-h-[70dvh] flex-col overflow-hidden rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
        fullWidth ? "w-full" : "md:w-[330px]",
        "md:max-h-[calc(100dvh-9rem)]",
      )}
    >
      <div className="flex items-center gap-2 border-b border-[var(--line)] px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold leading-snug text-[var(--ink)]">
            <span className="block truncate">{origin ?? "–"}</span>
            <span className="block truncate text-[var(--ink-muted)]">→ {destination ?? "–"}</span>
          </p>
          <p className="text-[12px] text-[var(--ink-muted)]">
            {connections.length === 0
              ? "keine Verbindungen"
              : connections.length === 1
                ? "1 Verbindung"
                : `max. ${Math.min(5, connections.length)} von ${connections.length} Verbindungen`}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Verbindungen aktualisieren"
          title="Aktualisieren"
          className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
        >
          <Icon name="repeat" size={16} />
        </button>
        <button
          type="button"
          onClick={onNewSearch}
          aria-label="Ergebnisse schließen"
          title="Schließen"
          className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
        >
          <Icon name="x" size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain p-1.5">
        {isLoading && <StatePanel kind="loading" title="Verbindungen werden gesucht" description="Das dauert einen Moment." />}

        {!isLoading && error && (
          <StatePanel
            kind="error"
            title="Fahrplan gerade nicht erreichbar"
            description="Bitte noch einmal versuchen."
            details={error.message}
            action={onRetry ? { label: "Erneut versuchen", onClick: onRetry } : undefined}
          />
        )}

        {!isLoading && !error && connections.length === 0 && (
          <StatePanel
            kind="empty"
            title="Keine Verbindung gefunden"
            description="Versuche eine spätere Abfahrt, ein weiteres Verkehrsmittel oder ein anderes Ziel."
          />
        )}

        {!isLoading &&
          !error &&
          connections.slice(0, 5).map((connection, index) => (
            <ConnectionRow
              key={`${connection.depart}-${connection.arrive}-${index}`}
              connection={connection}
              index={index}
              selected={selectedIndex === index}
              onSelect={() => onSelect(connection, index)}
            />
          ))}
      </div>

      <div className="flex gap-2 border-t border-[var(--line)] p-2">
        <button
          type="button"
          disabled={paging}
          onClick={() => onPage("prev")}
          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-field)] border border-[var(--line)] text-[13px] text-[var(--ink)] disabled:opacity-50"
        >
          <Icon name="arrow-left" size={15} />
          Früher
        </button>
        <button
          type="button"
          disabled={paging}
          onClick={() => onPage("next")}
          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-field)] border border-[var(--line)] text-[13px] text-[var(--ink)] disabled:opacity-50"
        >
          Später
          <Icon name="arrow-right" size={15} />
        </button>
      </div>
    </div>
  );
}
