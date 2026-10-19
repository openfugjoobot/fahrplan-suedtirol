"use client";

import type { Connection } from "@/domain/connection";
import { ConnectionCard } from "./ConnectionCard";

interface ConnectionListProps {
  origin: string | null;
  destination: string | null;
  connections: Connection[];
  selectedIndex: number | null;
  onSelect: (connection: Connection, index: number) => void;
  onNewSearch: () => void;
  onRefresh: () => void;
  onPage: (direction: "prev" | "next") => void;
  paging: boolean;
}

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
}: ConnectionListProps) {
  return (
    <section
      aria-label="Verbindungen"
      className="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-panel)] md:w-[452px]"
    >
      <header className="border-b border-[var(--color-border)] px-4 py-3">
        <h2 className="text-[15px] font-bold text-[var(--color-text-strong)]">
          {origin} → {destination}
        </h2>
        <div className="mt-1 flex items-center gap-3 text-sm">
          <span className="text-[var(--color-text-muted)]">{connections.length} Verbindungen</span>
          <button type="button" onClick={onNewSearch} className="text-[var(--color-brand)]">
            neue Suche
          </button>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Aktualisieren"
            className="ml-auto grid size-8 place-items-center rounded-full border border-[var(--color-brand)]"
          >
            ↻
          </button>
        </div>
      </header>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {connections.length === 0 && (
          <p className="px-2 py-6 text-center text-sm text-[var(--color-text-muted)]">
            Keine Verbindung gefunden.
          </p>
        )}
        {connections.map((connection, index) => (
          <ConnectionCard
            key={`${connection.depart}-${connection.arrive}-${index}`}
            connection={connection}
            selected={index === selectedIndex}
            onSelect={() => onSelect(connection, index)}
          />
        ))}
      </div>

      <footer className="flex border-t border-[var(--color-border)]">
        <button type="button" onClick={() => onPage("prev")} disabled={paging} className="flex-1 py-3 text-sm text-[var(--color-brand)] disabled:text-[var(--color-text-muted)]">
          ‹ früher
        </button>
        <button type="button" onClick={() => onPage("next")} disabled={paging} className="flex-1 border-l border-[var(--color-border)] py-3 text-sm text-[var(--color-brand)] disabled:text-[var(--color-text-muted)]">
          {paging ? "lade…" : "später ›"}
        </button>
      </footer>
    </section>
  );
}
