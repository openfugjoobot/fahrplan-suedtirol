"use client";

import type { Connection } from "@/domain/connection";
import { ConnectionRow } from "./ConnectionRow";
import { StatePanel } from "@/components/ui/StatePanel";
import { Icon } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@/components/ui/Sheet";
import { NearbyDepartures } from "@/components/departures/NearbyDepartures";
import type { Departure } from "@/domain/departure";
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
  /** Nur Start gewählt: Abfahrten der Haltestellen im Umkreis statt Verbindungen. */
  departures?: Departure[] | null;
  /** Die Abfahrten gehören zu genau einer gewählten Haltestelle. */
  departuresSingleStop?: boolean;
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
  departures = null,
  departuresSingleStop = false,
}: ConnectionListProps) {
  const departuresMode = departures !== null;
  return (
    <Sheet className="md:rounded-[var(--radius-sheet)]">
      <SheetHeader className="px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold leading-snug text-[var(--ink)]">
            <span className="block truncate">{origin ?? "–"}</span>
            {!departuresMode && (
              <span className="block truncate text-[var(--ink-muted)]">→ {destination ?? "–"}</span>
            )}
            {departuresMode && (
              <span className="block truncate text-[var(--ink-muted)]">
                {departuresSingleStop ? "Abfahrten" : "Abfahrten in der Nähe"}
              </span>
            )}
          </p>
        </div>
        {/* Aktionen wie in den Details: eine Flex-Zeile, gleiche Buttongröße. */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Verbindungen aktualisieren"
            title="Aktualisieren"
            className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="repeat" size={16} />
          </button>
          <button
            type="button"
            onClick={onNewSearch}
            aria-label="Ergebnisse schließen"
            title="Schließen"
            className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      </SheetHeader>

      <SheetBody className={departuresMode ? "" : "p-1.5"}>
        {departuresMode ? (
          <NearbyDepartures departures={departures ?? []} singleStop={departuresSingleStop} />
        ) : null}
        {!departuresMode && isLoading && <StatePanel kind="loading" title="Verbindungen werden gesucht" description="Das dauert einen Moment." />}

        {!departuresMode && !isLoading && error && (
          <StatePanel
            kind="error"
            title="Fahrplan gerade nicht erreichbar"
            description="Bitte noch einmal versuchen."
            details={error.message}
            action={onRetry ? { label: "Erneut versuchen", onClick: onRetry } : undefined}
          />
        )}

        {!departuresMode && !isLoading && !error && connections.length === 0 && (
          <StatePanel
            kind="empty"
            title="Keine Verbindung gefunden"
            description="Versuche eine spätere Abfahrt, ein weiteres Verkehrsmittel oder ein anderes Ziel."
          />
        )}

        {!departuresMode &&
          !isLoading &&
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
      </SheetBody>

      {!departuresMode && (
      <SheetFooter>
        {/* Früher/Später nebeneinander — ohne flex standen sie untereinander. */}
        <div className="flex gap-2">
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
      </SheetFooter>
      )}
    </Sheet>
  );
}
