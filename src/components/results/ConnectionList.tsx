"use client";

import type { Connection } from "@/domain/connection";
import { useT } from "@/i18n/provider";
import { ConnectionRow } from "./ConnectionRow";
import { ListLoading } from "@/components/ui/ListLoading";
import { StatePanel } from "@/components/ui/StatePanel";
import { errorDetails } from "@/lib/errorDetails";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@/components/ui/Sheet";
import { MAP_OVERLAY, SHEET_HEAD, SHEET_LIFT, SHEET_ROW } from "@/lib/sheetMarkers";
import { placePrefix, shortStopName } from "@/lib/efaPlace";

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
  /** Abfahrtszeile angetippt: Fahrzeugverlauf öffnen. */
  onSelectDeparture?: (departure: Departure) => void;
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
  departuresLabel,
  departuresUpdatedAt = null,
  departuresFetching = false,
  loadingLabel,
  shareStop = null,
  originIsLocation = false,
  destinationIsLocation = false,
  onSelectDeparture,
  autoReload = true,
  onAutoReloadChange,
}: ConnectionListProps) {
  const t = useT();
  const departuresMode = departures !== null;
  // Beschriftungen kommen aus dem Katalog; die Props bleiben als Uebersteuerung.
  const listLabel = departuresLabel ?? t("results.departures");
  const loadingText = loadingLabel ?? t("results.searching");
  /*
    Abfahrten EINER gewaehlten Haltestelle: EFA schreibt den Namen als
    "Ort, Haltestelle" ("Seis (Kastelruth), Busbahnhof"). In der Kopfzeile
    brach das auf zwei Zeilen um. Jetzt steht der Haltestellenteil gross, der
    Ort — mit dem Modus-Label — klein darunter. Namen ohne
    Komma bleiben unveraendert.
  */
  const singleStop = departuresMode && departuresSingleStop && Boolean(origin);
  const title = singleStop ? shortStopName(origin) : (origin ?? "–");
  const stopPlace = singleStop ? placePrefix(origin) : null;
  return (
    <Sheet
      /*
        Benannte Fläche: Screenreader und Tests können die Ergebnisliste
        ansprechen. Im Abfahrtsmodus heißt sie wie die Überschrift
        („Abfahrten“/„Ankünfte“), sonst „Verbindungen“.
      */
      ariaLabel={departuresMode ? listLabel : t("results.connections")}
      className="md:rounded-[var(--radius-sheet)]"
      {...{ [MAP_OVERLAY]: "" }}
    >
      <SheetHeader className="px-4 pt-1.5 pb-2.5" {...{ [SHEET_HEAD]: "" }}>
        <div className="min-w-0 flex-1">
          {/*
            Kopf zwei Zeilen: lange Ortsnamen wurden auf eine Zeile gekuerzt
            („Graun im Vinschgau, Mela…"). Jetzt bricht der Name um, das
            Icon bleibt an der ersten Zeile.
          */}
          <p className="flex items-start gap-1.5 text-base font-semibold leading-tight text-[var(--ink)]">
            {originIsLocation ? (
              <Icon name="locate-fixed" size={15} className="mt-0.5 shrink-0 text-[var(--brand)]" />
            ) : null}
            <span className="line-clamp-2 min-w-0">{title}</span>
          </p>
          <p className="mt-0.5 flex items-start gap-1.5 text-xs leading-tight text-[var(--ink-muted)]">
            {departuresMode ? (
              departuresSingleStop ? (
                <span className="line-clamp-2 min-w-0">
                  {stopPlace ? `${stopPlace} · ${listLabel}` : listLabel}
                </span>
              ) : (
                <span className="line-clamp-2 min-w-0">{t("results.nearbyTitle", { label: listLabel })}</span>
              )
            ) : (
              <>
                {destinationIsLocation ? (
                  <Icon name="locate-fixed" size={12} className="mt-0.5 shrink-0 text-[var(--brand)]" />
                ) : null}
                <span className="line-clamp-2 min-w-0">{`→ ${destination ?? "–"}`}</span>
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
            <IconButton
              icon="repeat"
              size="touch"
              iconSize={16}
              tone={autoReload ? "brand" : "muted"}
              label={autoReload ? t("results.autoDisable") : t("results.autoEnable")}
              aria-pressed={autoReload}
              title={autoReload ? t("results.autoOn") : t("results.autoOff")}
              onClick={() => onAutoReloadChange?.(!autoReload)}
            />
          ) : (
            <IconButton
              icon="repeat"
              size="lg"
              iconSize={16}
              label={t("results.refreshAria")}
              title={t("results.refresh")}
              onClick={onRefresh}
            />
          )}
          <IconButton
            icon="x"
            size="touch"
            iconSize={18}
            label={t("results.closeAria")}
            title={t("results.close")}
            onClick={onClose}
          />
        </div>
      </SheetHeader>

      {/*
        `data-sheet-lift`: ein Tipp irgendwo im Inhalt holt das Sheet ganz auf
        (full) — außer auf einer Zeile mit eigener Aktion. Klicks im Kopf heben
        nichts an.

        Der Innenabstand bleibt auch im Ladezustand gleich: Abfahrten fuellen
        die Breite (`""`, die Zeilen bringen `px-4` und die Trennlinien
        laufen bis zum Rand), Verbindungen bekommen `p-1.5`. Das frueher
        eigene `pb-0` im Ladezustand ist entfallen — die Statuszeile des
        Skeletons steht seit 22.12. oben, nicht mehr buendig am unteren Rand.
      */}
      <SheetBody className={departuresMode ? "" : "p-1.5"} {...{ [SHEET_LIFT]: "" }}>
        {departuresMode && !error && locating && !(departures ?? []).length ? (
          <ListLoading label={t("results.locating")} variant="departure" rows={6} />
        ) : null}
        {departuresMode && !error && !(locating && !(departures ?? []).length) ? (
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
            onSelect={onSelectDeparture}
          />
        ) : null}
        {/* Ladezustand: leere Zeilen im Format der Verbindungen, damit beim
            Eintreffen der Ergebnisse nichts springt. */}
        {!departuresMode && (isLoading || locating) && !connections.length && !error && (
          <ListLoading
            label={locating ? t("results.locating") : loadingText}
            rows={5}
          />
        )}

        {/* Nachladen (Blättern, Aktualisieren): die alte Liste bleibt stehen,
            darüber nur ein schmaler Streifen — nichts springt. */}
        {!departuresMode && !isLoading && paging && connections.length > 0 && (
          <div
            role="status"
            aria-label={t("results.loadingMoreAria")}
            className="sticky top-0 z-10 h-0.5 overflow-hidden bg-[var(--canvas)]"
          >
            <span className="fp-busy-sweep block h-full w-full bg-[linear-gradient(90deg,transparent,var(--brand),transparent)] bg-[length:45%_100%] bg-no-repeat" />
          </div>
        )}

        {!isLoading && error && (
          /*
            Der eine Fehlerzustand für beide Modi: Verbindungen und Abfahrten
            teilen sich das Blatt. `results.failedHint` ist die gemeinsame
            Ursache-Zeile („Der Fahrplan-Server hat nicht geantwortet.“) — der
            genaue Befund steht aufklappbar darunter.
          */
          <StatePanel
            kind="error"
            title={departuresMode ? t("error.departures") : t("results.failed")}
            description={t("results.failedHint")}
            details={errorDetails(error)}
            action={onRetry ? { label: t("results.retry"), onClick: onRetry } : undefined}
          />
        )}

        {!departuresMode && !isLoading && !error && connections.length === 0 && (
          <StatePanel
            kind="empty"
            title={t("results.empty")}
            description={t("results.emptyHint")}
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
              <div {...{ [SHEET_ROW]: "" }}>
                <ConnectionRow
                  connection={connection}
                  index={index}
                  selected={selectedIndex === index}
                  onSelect={() => onSelect(connection, index)}
                />
              </div>
            </div>
          ))}
      </SheetBody>

      {/* Kein Blättern im Fehlerzustand: „Früher/Später“ verspricht eine Liste,
          die es gerade nicht gibt. Der Weg zurück ist „Erneut versuchen“. */}
      {!departuresMode && !error && (
      <SheetFooter>
        {/* Früher/Später nebeneinander — ohne flex standen sie untereinander. */}
        <div className="flex gap-2">
        <button
          type="button"
          disabled={paging}
          onClick={() => onPage("prev")}
          className="flex h-11 md:h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-field)] border border-[var(--line)] text-sm text-[var(--ink)] disabled:cursor-not-allowed disabled:text-[var(--ink-muted)]"
        >
          <Icon name="arrow-left" size={15} />{t("results.earlier")}</button>
        <button
          type="button"
          disabled={paging}
          onClick={() => onPage("next")}
          className="flex h-11 md:h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-field)] border border-[var(--line)] text-sm text-[var(--ink)] disabled:cursor-not-allowed disabled:text-[var(--ink-muted)]"
        >{t("results.later")}<Icon name="arrow-right" size={15} />
        </button>
        </div>
      </SheetFooter>
      )}
    </Sheet>
  );
}
