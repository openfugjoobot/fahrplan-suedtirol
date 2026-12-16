"use client";

import type { SearchOptions } from "@/domain/searchOptions";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { DEFAULT_FILTERS } from "./filters";

/*
  Reihenfolge und Bedeutung wie gehabt (leasttime/leastinterchange/
  leastwalking). Kurz genug fuer EINE Zeile: „kurze Fusswege" brach in der
  420-px-Karte um.
*/
const ROUTE_TYPES = [
  { id: "leasttime", label: "filter.fast" as const },
  { id: "leastinterchange", label: "filter.fewChanges" as const },
  { id: "leastwalking", label: "filter.shortWalks" as const },
] as const;

/*
  Umstiege: beliebig, max. 1, max. 2 — und als LETZTE Option die
  Direktverbindung (0 Umstiege, Wunsch 17.12.). Alle vier bleiben in einer
  Zeile; das Label ist dafuer kurz.
*/
const CHANGES = [null, 1, 2, 0] as const;

/**
 * Filter der Suchmaske — direkt in der Maske, nicht mehr als eigenes Blatt
 * (Wunsch 17.12.). Kontrolliert: die Maske haelt den Wert.
 */
export function FilterControls({
  value,
  onChange,
}: {
  value: SearchOptions;
  onChange: (next: SearchOptions) => void;
}) {
  const t = useT();

  /*
    Eine Zeile, immer: die Optionen teilen sich die Breite (`flex-1`), lange
    Texte werden abgeschnitten statt umzubrechen. Gewaehlt = Markenflaeche.
  */
  /*
    Beschriftung so gross wie die uebrigen Filterzeilen (`text-sm`). Damit es
    in EINER Zeile bleibt, richten sich die Segmente nach ihrem Text und
    teilen sich den Rest — nicht umgekehrt (gleiche Breite haette „wenig
    Umstiege" abgeschnitten).
  */
  const segment = (on: boolean) =>
    cn(
      "min-w-0 whitespace-nowrap rounded-[var(--radius-pill)] px-2 py-1.5 text-center text-sm transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)]",
      on
        ? "bg-[var(--brand)] font-semibold text-[var(--on-line)]"
        : "text-[var(--ink)] hover:bg-[var(--surface)]",
    );

  const segmentRow =
    "flex w-full items-center justify-between gap-1 rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] p-0.5";

  const changesLabel = (value: (typeof CHANGES)[number]) => {
    if (value === null) return t("filter.any");
    if (value === 0) return t("filter.direct");
    return `${t("filter.max")} ${value}`;
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="mb-1.5 text-sm font-bold text-[var(--ink)]">{t("filter.routeType")}</p>
        <div className={segmentRow} role="group" aria-label={t("filter.routeType")}>
          {ROUTE_TYPES.map((route) => (
            <button
              key={route.id}
              type="button"
              aria-pressed={value.routeType === route.id}
              className={segment(value.routeType === route.id)}
              onClick={() => onChange({ ...value, routeType: route.id })}
            >
              {t(route.label)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-bold text-[var(--ink)]">{t("filter.changes")}</p>
        <div className={segmentRow} role="group" aria-label={t("filter.changes")}>
          {CHANGES.map((changes) => (
            <button
              key={String(changes)}
              type="button"
              aria-pressed={value.maxChanges === changes}
              className={segment(value.maxChanges === changes)}
              onClick={() => onChange({ ...value, maxChanges: changes })}
            >
              {changesLabel(changes)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold text-[var(--ink)]">{t("filter.accessibility")}</p>
        <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
          <input
            type="checkbox"
            className="size-4 accent-[var(--brand)]"
            checked={Boolean(value.noStairs)}
            onChange={(event) => onChange({ ...value, noStairs: event.target.checked })}
          />
          {t("filter.avoidStairs")}
        </label>
        <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
          <input
            type="checkbox"
            className="size-4 accent-[var(--brand)]"
            checked={Boolean(value.longDistance)}
            onChange={(event) => onChange({ ...value, longDistance: event.target.checked })}
          />
          {t("filter.longDistance")}
        </label>
      </div>

      <button
        type="button"
        onClick={() => onChange(DEFAULT_FILTERS)}
        className="flex items-center gap-1.5 self-start rounded-full border border-[var(--brand)] px-3 py-1.5 text-sm font-semibold text-[var(--brand)]"
      >
        <Icon name="rotate-ccw" size={15} />
        {t("filter.reset")}
      </button>
    </div>
  );
}
