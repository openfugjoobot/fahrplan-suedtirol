"use client";

import type { Connection } from "@/domain/connection";
import { ConnectionRow } from "./ConnectionRow";
import { ListLoading } from "@/components/ui/ListLoading";
import { StatePanel } from "@/components/ui/StatePanel";
import { Icon } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@/components/ui/Sheet";

import { NearbyDepartures } from "@/components/departures/NearbyDepartures";
import { DeparturesShareButton, type ShareableStop } from "@/components/departures/DeparturesShareButton";
import type { Departure } from "@/domain/departure";

interface ConnectionListProps {
  origin: string | null;
  destination: string | null;
  connections: Connection[];
  selectedIndex: number | null;
  /** Zeile antippen: Verbindung auf die Karte UND ihre Details öffnen. */
  onSelect: (connection: Connection, index: number) => void;
  /**
   * X in der Kopfzeile: Maske leeren und Sheet schließen.
   * Kopfklicks heben das Sheet nicht an — nur Zeilen, Griff und Neuladen tun das.
   */
  onClose: () => void;
  onRefresh: () => void;
  onPage: (direction: "prev" | "next") => void;
  paging: boolean;
  isLoading?: boolean;
  /** GPS-Ortung läuft: Skeleton zeigen, damit nichts leer wirkt. */
  locating?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  /** Nur Start gewählt: Abfahrten der Haltestellen im Umkreis statt Verbindungen. */
  departures?: Departure[] | null;
  /** Die Abfahrten gehören zu genau einer gewählten Haltestelle. */
  departuresSingleStop?: boolean;
  /** Zeitpunkt der letzten Abfahrts-Antwort (ms) — für „vor X s aktualisiert“. */
  departuresUpdatedAt?: number | null;
  /** Abfahrten werden gerade nachgeladen. */
  departuresFetching?: boolean;
  /** Klartext auf der Skizzenkarte im Ladezustand. */
  loadingLabel?: string;
  /** Überschrift im Abfahrtsmodus: "Abfahrten" oder "Ankünfte". */
  departuresLabel?: string;
  /**
   * Gewählte Haltestelle im Abfahrtsmodus. Gesetzt: Kopfzeile bekommt einen
   * Teilen-Knopf für genau diese Abfahrten.
   */
  shareStop?: ShareableStop | null;
  /** Start/Ziel ist der eigene Standort (GPS) — eigenes Symbol im Kopf. */
  originIsLocation?: boolean;
  destinationIsLocation?: boolean;
  /** Suchdatum (YYYY-MM-DD) für „anderes Datum“-Kennzeichnung in Verbindungen. */
  searchDate?: string | null;
  /** Abfahrtszeile angetippt: Fahrzeugverlauf öffnen. */
  onSelectDeparture?: (departure: Departure) => void;
  /**
   * Wahr, wenn die Liste aufgeklappt ist. Mobil oeffnet der Tipp auf eine Zeile
   * erst dann den Fahrzeugverlauf — bei peek zieht er nur das Sheet auf.
   */
  departuresSelectEnabled?: boolean;
  /** Auto-Reload der Abfahrten (kontrolliert von außen; Standard an). */
  autoReload?: boolean;
  onAutoReloadChange?: (value: boolean) => void;
}

/** Ergebnisfläche: Liste, Paging und die drei Zustände. */
export function ConnectionList({
  origin,
  destination,
  connections,
  selectedIndex,
  onSelect,
  onClose,
  onRefresh,
  onPage,
  paging,
  isLoading = false,
  locating = false,
  error = null,
  onRetry,
  departures = null,
  departuresSingleStop = false,
  departuresLabel = "Abfahrten",
  departuresUpdatedAt = null,
  departuresFetching = false,
  loadingLabel = "Verbindungen werden gesucht",
  shareStop = null,
  originIsLocation = false,
  destinationIsLocation = false,
  searchDate = null,
  onSelectDeparture,
  departuresSelectEnabled = true,
  autoReload = true,
  onAutoReloadChange,
}: ConnectionListProps) {
  const departuresMode = departures !== null;
  return (
    <Sheet
      /*
        Benannte Fläche: Screenreader und Tests können die Ergebnisliste
        ansprechen. Im Abfahrtsmodus heißt sie wie die Überschrift
        („Abfahrten“/„Ankünfte“), sonst „Verbindungen“.
      */
      ariaLabel={departuresMode ? departuresLabel : "Verbindungen"}
      className="md:rounded-[var(--radius-sheet)]"
      data-map-overlay
    >
      <SheetHeader className="px-4 pt-1.5 pb-2.5" data-sheet-head>
        <div className="min-w-0 flex-1">
          {/* Titel wie in den Details: 15px semibold, Unterzeile 12px. */}
          <p className="flex items-center gap-1.5 truncate text-[15px] font-semibold leading-tight text-[var(--ink)]">
            {originIsLocation ? (
              <Icon name="locate-fixed" size={15} className="shrink-0 text-[var(--brand)]" />
            ) : null}
            {origin ?? "–"}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] leading-tight text-[var(--ink-muted)]">
            {departuresMode ? (
              departuresSingleStop ? (
                departuresLabel
              ) : (
                `${departuresLabel} in der Nähe`
              )
            ) : (
              <>
                {destinationIsLocation ? (
                  <Icon name="locate-fixed" size={12} className="shrink-0 text-[var(--brand)]" />
                ) : null}
                {`→ ${destination ?? "–"}`}
              </>
            )}
          </p>
        </div>
        {/* Aktionen wie in den Details: eine Flex-Zeile, gleiche Buttongröße. */}
        <div className="flex shrink-0 items-center gap-1">
          {/* Nur bei EINER gewählten Haltestelle: „in der Nähe“ hat kein Ziel zum Teilen. */}
          {departuresMode && departuresSingleStop && shareStop ? (
            <DeparturesShareButton stop={shareStop} departures={departures ?? []} />
          ) : null}
          {/*
            Ein einziger Aktualisieren-Knopf, je nach Modus:
            - Abfahrten: Auto-Reload an/aus (Standard an, alle 30 s)
            - Verbindungen: einmaliges Neuladen
            Beides gleichzeitig war doppelt gemoppelt — zwei gleiche Symbole.
          */}
          {departuresMode ? (
            <button
              type="button"
              onClick={() => onAutoReloadChange?.(!autoReload)}
              aria-label={autoReload ? "Auto-Aktualisierung ausschalten" : "Auto-Aktualisierung einschalten"}
              aria-pressed={autoReload}
              title={autoReload ? "Auto-Aktualisierung an" : "Auto-Aktualisierung aus"}
              className={
                autoReload
                  ? "grid size-9 place-items-center rounded-full text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                  : "grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
              }
            >
              <Icon name="repeat" size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Verbindungen aktualisieren"
              title="Aktualisieren"
              className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
            >
              <Icon name="repeat" size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Ergebnisse schließen"
            title="Schließen"
            className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      </SheetHeader>

      {/*
        `data-sheet-lift`: ein Tipp irgendwo im Inhalt holt das Sheet ganz auf
        (full) — außer auf einer Zeile mit eigener Aktion. Klicks im Kopf heben
        nichts an.
      */}
      <SheetBody className={departuresMode ? "" : "p-1.5"} data-sheet-lift>
        {departuresMode && locating && !(departures ?? []).length ? (
          <ListLoading label="Standort wird ermittelt" variant="departure" rows={6} />
        ) : null}
        {departuresMode && !(locating && !(departures ?? []).length) ? (
          <NearbyDepartures
            departures={departures ?? []}
            singleStop={departuresSingleStop}
            updatedAt={departuresUpdatedAt}
            isFetching={departuresFetching}
            autoReload={autoReload}
            /*
              „In der Nähe" (mehrere Haltestellen): nur die Zeit, kein Datum —
              die Liste mischt sonst Zeiten über Tagesgrenzen hinweg.
              Eine bewusst gewählte Haltestelle darf das Datum zeigen.
            */
            searchDate={departuresSingleStop ? searchDate : null}
            onSelect={onSelectDeparture}
            selectEnabled={departuresSelectEnabled}
          />
        ) : null}
        {/* Ladezustand: leere Zeilen im Format der Verbindungen, damit beim
            Eintreffen der Ergebnisse nichts springt. */}
        {!departuresMode && (isLoading || locating) && !connections.length && (
          <ListLoading
            label={locating ? "Standort wird ermittelt" : loadingLabel}
            rows={5}
          />
        )}

        {/* Nachladen (Blättern, Aktualisieren): die alte Liste bleibt stehen,
            darüber nur ein schmaler Streifen — nichts springt. */}
        {!departuresMode && !isLoading && paging && connections.length > 0 && (
          <div
            role="status"
            aria-label="Weitere Verbindungen werden geladen"
            className="sticky top-0 z-10 h-0.5 overflow-hidden bg-[var(--canvas)]"
          >
            <span className="fp-busy-sweep block h-full w-full bg-[linear-gradient(90deg,transparent,var(--brand),transparent)] bg-[length:45%_100%] bg-no-repeat" />
          </div>
        )}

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
            <div
              key={`${connection.depart}-${connection.arrive}-${index}`}
              style={{ "--i": index } as React.CSSProperties}
              data-animate-row=""
            >
              {/* `data-sheet-row`: eigene Aktion. Ein Tipp hier wählt die
                  Verbindung — er soll nicht zusätzlich das Sheet aufziehen. */}
              <div data-sheet-row>
                <ConnectionRow
                  connection={connection}
                  index={index}
                  selected={selectedIndex === index}
                  onSelect={() => onSelect(connection, index)}
                  searchDate={searchDate}
                />
              </div>
            </div>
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
