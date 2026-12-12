"use client";

import { useEffect, useState } from "react";
import type { SearchOptions } from "@/domain/searchOptions";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@/components/ui/Sheet";
import { DragSheet } from "@/components/ui/DragSheet";
import type { SheetSnap } from "@/lib/sheetGeometry";
import { storage } from "@/lib/storage";

/*
  Nur noch, was nachweislich wirkt (gegen EFA geprueft, 25.10.):
  `routeType` (leastwalking laesst Fußwege weg), `maxChanges`, die
  Barrierefrei-Flags (aendern die Route) und `longDistance`
  (`lineRestriction`). Entfernt: Verkehrsmittel (steht in der Hauptmaske),
  Fußweg-Geschwindigkeit (`changeSpeed` — in keinem Test ein Unterschied) und
  Fahrradmitnahme (`bikeTakeAlong` — kein gueltiger Optionsname, EFA kennt
  nur `bike`).
*/
export const DEFAULT_FILTERS: SearchOptions = {
  routeType: "leasttime",
  maxChanges: null,
  noStairs: false,
  longDistance: false,
};

/*
  Kurz genug fuer EINE Zeile: "kurze Fußwege" brach in der 420-px-Karte um.
  Reihenfolge und Bedeutung bleiben (leasttime/leastinterchange/leastwalking).
*/
const ROUTE_TYPES = [
  { id: "leasttime", label: "filter.fast" as const },
  { id: "leastinterchange", label: "filter.fewChanges" as const },
  { id: "leastwalking", label: "filter.shortWalks" as const },
] as const;

/*
  Nur noch „Treppen vermeiden": Rolltreppen, Fahrstuehle, Niederflur und
  Rollstuhl sind auf Wunsch raus (25.10.).
  `noSolidStairs` heißt „feste Treppen vermeiden" — das Label sagte vorher
  das Gegenteil („mit Treppen und Stufen").
*/
const IMPAIRMENTS = [
  { id: "noStairs", label: "filter.avoidStairs" as const },
] as const;

/**
 * Nur die ECHTEN Abweichungen vom Standard aus einem Options-Objekt. Noetig,
 * weil das Formular beim ersten Rendern die Standardwerte traegt (sie werden
 * weitergereicht) — die duerfen die gespeicherten Filter nicht verdecken.
 * Ein Zuruecksetzen wirkt trotzdem: es schreibt die Standardwerte in den
 * Speicher, und die sind dann der gespeicherte Stand.
 */
export function chosenFilters(options?: SearchOptions | null): Partial<SearchOptions> {
  if (!options) return {};
  const out: Partial<SearchOptions> = {};
  if (options.routeType && options.routeType !== DEFAULT_FILTERS.routeType) {
    out.routeType = options.routeType;
  }
  if (options.maxChanges != null) out.maxChanges = options.maxChanges;
  if (options.noStairs) out.noStairs = true;
  if (options.longDistance) out.longDistance = true;
  return out;
}

/**
 * Wirksame Filter: Standardwerte < gespeicherte Werte < echte Auswahl aus dem
 * Formular. Dieselbe Reihenfolge nutzt die Suchmaske.
 */
export function effectiveFilters(formOptions?: SearchOptions | null): SearchOptions {
  return { ...DEFAULT_FILTERS, ...(storage.filters() ?? {}), ...chosenFilters(formOptions) };
}

export function activeFilterCount(filters: SearchOptions): number {
  let count = 0;
  if (filters.routeType && filters.routeType !== "leasttime") count += 1;
  if (filters.maxChanges != null) count += 1;
  for (const { id } of IMPAIRMENTS) if (filters[id]) count += 1;
  if (filters.longDistance) count += 1;
  return count;
}

interface FilterSheetProps {
  initial: SearchOptions;
  onApply: (filters: SearchOptions) => void;
  onClose: () => void;
}

export function FilterSheet({
  initial, onApply, onClose }: FilterSheetProps) {
  const t = useT();
  const [draft, setDraft] = useState<SearchOptions>(initial);
  /*
    Wie die uebrigen Sheets: mobil als Bottom-Sheet mit Stufen, am Desktop
    mittig als Karte. Vorher lag ein eigenes Overlay IN der Suchkarte —
    dadurch klebte es am Desktop an der falschen Stelle.
  */
  const [snap, setSnap] = useState<SheetSnap>("full");
  /*
    Desktop: die Karte steht im Spaltenfluss direkt unter der Suchmaske und
    verdraengt dort die Ergebnisliste — kein schwebendes Modal. Mobil: eigenes
    Bottom-Sheet ueber einer dunklen Flaeche.
  */

  useEffect(() => setDraft(initial), [initial]);

  const chip = (on: boolean) =>
    cn(
      "rounded-full border px-3.5 py-1.5 text-sm",
      on
        /*
          `--on-line` statt einer fest verdrahteten weissen Schrift: im
          Dunkelmodus ist `--brand` hellblau, weisse Schrift darauf war kaum
          lesbar. Und der nicht gewaehlte Chip hatte einen festen weissen
          Hintergrund — im Dunkelmodus ein weisser Chip mit fast weisser
          Schrift (Kontrast 1,16:1). `--surface` passt sich beiden Themes an.
        */
        ? "border-[var(--brand)] bg-[var(--brand)] font-semibold text-[var(--on-line)]"
        : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]",
    );

  const sheet = (
    <DragSheet
        snap={snap}
        onSnapSettled={setSnap}
        onInteract={() => setSnap("full")}
        /*
          Ohne Suchmaske: Die Maske tritt beim Filtern weg, also darf das Blatt
          bis unter die Kopfzeile reichen. Mit `--chrome-top` bliebe oben ein
          leerer Kartenstreifen von der Höhe der ausgeblendeten Maske.
        */
        noMask
        className="md:static md:!h-auto"
      >
      <Sheet role="dialog" ariaLabel={t("filter.title")} className="max-h-full md:w-[420px]" onClose={onClose}>
        <SheetHeader className="px-4 pt-3 pb-2.5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink)]">
            <Icon name="filter" size={18} className="text-[var(--brand)]" />
            {t("filter.title")}
          </h2>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={onClose} aria-label={t("filter.close")} className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]">
              <Icon name="x" size={18} />
            </button>
          </div>
        </SheetHeader>

        <SheetBody className="px-4 pb-5">
          {/* Kein Verkehrsmittel-Filter: der steht in der Hauptmaske. */}
          <h3 className="mt-1 mb-2 text-sm font-bold text-[var(--ink)]">{t("filter.routeType")}</h3>
          <div className="flex flex-wrap gap-2">
            {ROUTE_TYPES.map((route) => (
              <button key={route.id} type="button" className={chip(draft.routeType === route.id)} onClick={() => setDraft({ ...draft, routeType: route.id })}>
                {t(route.label)}
              </button>
            ))}
          </div>

          <h3 className="mt-4 mb-2 text-sm font-bold text-[var(--ink)]">{t("filter.changes")}</h3>
          <div className="flex flex-wrap gap-2">
            {/* „nur direkt" (maxChanges=0) ist auf Wunsch raus (25.10.). */}
            {[null, 1, 2].map((value) => (
              <button key={String(value)} type="button" className={chip(draft.maxChanges === value)} onClick={() => setDraft({ ...draft, maxChanges: value })}>
                {value === null ? t("filter.any") : `${t("filter.max")} ${value}`}
              </button>
            ))}
          </div>

          <h3 className="mt-4 mb-2 text-sm font-bold text-[var(--ink)]">{t("filter.accessibility")}</h3>
          <div className="flex flex-col gap-2.5">
            {IMPAIRMENTS.map((entry) => (
              <label key={entry.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--brand)]"
                  checked={Boolean(draft[entry.id])}
                  onChange={(event) => setDraft({ ...draft, [entry.id]: event.target.checked })}
                />
                {t(entry.label)}
              </label>
            ))}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--brand)]"
                checked={Boolean(draft.longDistance)}
                onChange={(event) => setDraft({ ...draft, longDistance: event.target.checked })}
              />
              {t("filter.longDistance")}
            </label>
          </div>
        </SheetBody>

        <SheetFooter className="flex justify-between gap-2 px-4 py-3">
          <button type="button" className="flex items-center gap-1.5 rounded-full border border-[var(--brand)] px-4 py-2 text-sm font-semibold text-[var(--brand)]" onClick={() => setDraft(DEFAULT_FILTERS)}>
            <Icon name="arrow-up-down" size={15} />
            {t("filter.reset")}
          </button>
          <button
            type="button"
            className="rounded-full bg-[var(--brand)] px-5 py-2 text-sm font-semibold text-[var(--on-line)]"
            onClick={() => {
              // Verkehrsmittel setzt die Hauptmaske — hier nicht anfassen.
              onApply(draft);
              onClose();
            }}
          >
            {t("filter.apply")}
          </button>
        </SheetFooter>
      </Sheet>
    </DragSheet>
  );

  /*
    Mobil KEINE eigene Maske: das Blatt haengt im selben klickdurchlaessigen
    Layer wie Liste, Detail und Meldungen (`data-map-overlay` am DragSheet).
    Vorher lag hier ein `Overlay` mit `fixed inset-0` — eine zweite, volle
    Klickflaeche ueber der Karte, die sich anders verhielt als die uebrigen
    Blaetter. Alle DragSheets sollen gleich funktionieren: Blatt bedienbar,
    daneben die Karte.
  */
  return sheet;
}
