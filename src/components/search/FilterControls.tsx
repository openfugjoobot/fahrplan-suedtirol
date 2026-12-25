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
  Direktverbindung (0 Umstiege, ). Alle vier bleiben in einer
  Zeile; das Label ist dafuer kurz.
*/
const CHANGES = [null, 1, 2, 0] as const;

/**
 * Filter der Suchmaske — direkt in der Maske, nicht mehr als eigenes Blatt
 * Kontrolliert: die Maske haelt den Wert.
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
    Damit es in EINER Zeile bleibt, richten sich die Segmente nach ihrem Text
    und teilen sich den Rest — nicht umgekehrt (gleiche Breite haette „wenig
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

  /*
    Zuruecksetzen sitzt in der Kopfzeile der ERSTEN Gruppe, nicht mehr in einer
    eigenen Zeile darunter: der Block war auf dem Telefon ~210 px hoch, der
    Deckel des Scrollbereichs aber nur 25vh (~184 px) — der Knopf lag bei
    jedem Oeffnen unter der Falz (gemeldet 25.12.). Als Icon-Knopf rechts
    neben „Verbindungsart" braucht er keine eigene Zeile; das Muster ist
    dasselbe wie beim „jetzt"-Reset im Uhrzeit-Feld.
    Er gilt fuer BEIDE Gruppen — deshalb steht er ueber der zweiten.
  */
  const resetButton = (
    <button
      type="button"
      onClick={() => onChange(DEFAULT_FILTERS)}
      aria-label={t("filter.reset")}
      title={t("filter.reset")}
      className="grid size-8 shrink-0 place-items-center rounded-full border border-[var(--line)] text-[var(--ink-muted)] transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--surface)] active:scale-[0.96]"
    >
      <Icon name="rotate-ccw" size={15} />
    </button>
  );

  /* Abschnittsbeschriftung wie auf der Karte („Favoriten", „Zuletzt gesucht"):
     klein, gesperrt, gedaempft — vorher stand hier fette Fliesstext-Groesse. */
  const groupLabel = "mb-1 min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]";

  return (
    <div className="flex flex-col gap-2">
      <div>
        <div className="mb-1 flex items-center gap-1.5">
          <p className={groupLabel}>{t("filter.routeType")}</p>
          {resetButton}
        </div>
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
        <p className={groupLabel}>{t("filter.changes")}</p>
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
    </div>
  );
}
