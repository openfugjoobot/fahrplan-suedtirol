"use client";

import { useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { LineBadge } from "@/components/ui/DelayBadge";
import { Icon } from "@/components/ui/Icon";

import { cn } from "@/lib/cn";

/** Dauer aus der EFA-Uhr ("03:36"): unter einer Stunde Minuten, sonst Stunden. */
function durationLabel(connection: Connection): string {
  const [h, m] = connection.duration.split(":");
  const hours = Number(h);
  const minutes = Number(m);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return connection.duration;
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")} h` : `${minutes} min`;
}

/** So viele Etappen stehen in der Zeile; der Rest steckt hinter `…`. */
const LEGS_VISIBLE = 3;

/**
 * Etappen-Badges wie die Favoriten-Pills in der Suchmaske:
 * zugeklappt drei Badges in einer Zeile (horizontal scrollbar), der `…`-Button
 * ist das letzte Glied der Kette; ein Klick klappt alle Badges umbrechend auf.
 */
function LegBadges({ legs }: { legs: Leg[] }) {
  const [expanded, setExpanded] = useState(false);
  const badge = (leg: Leg, key: string) => (
    <LineBadge
      key={key}
      line={leg.line}
      product={leg.product}
      symbol={leg.symbol}
      code={leg.code}
      mot={leg.mot}
      modeType={leg.modeType}
      durationMin={leg.durationMin}
      icon
    />
  );

  if (expanded) {
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        {legs.map((leg, index) => (
          <span key={`${leg.line}-${index}`} data-testid="leg-badge" className="shrink-0">
            {badge(leg, `${leg.line}-${index}`)}
          </span>
        ))}
      </span>
    );
  }

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        className="fav-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5 pr-1"
        data-testid="leg-chain"
      >
        {legs.slice(0, 3).map((leg, index) => (
          <span key={`${leg.line}-${index}`} data-testid="leg-badge" className="shrink-0">
            {badge(leg, `${leg.line}-${index}`)}
          </span>
        ))}
        {legs.length > 3 && (
          <button
            type="button"
            aria-label={`alle ${legs.length} Etappen anzeigen`}
            aria-expanded={false}
            data-testid="legs-expand"
            onClick={(event) => {
              // Der Klick gehört den Badges, nicht der Zeile (Detailansicht).
              event.stopPropagation();
              setExpanded(true);
            }}
            className="inline-flex h-6 shrink-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] px-2 text-[12px] leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
            style={{ marginRight: 2 }}
          >
            …
          </button>
        )}
      </span>
    </span>
  );
}

/**
 * Eine Verbindung. Zeiten sind die Hauptinformation: geplante Zeit klein,
 * erwartete Zeit groß; Verspätung als +N.
 */
export function ConnectionRow({
  connection,
  index,
  selected,
  onSelect,
}: {
  connection: Connection;
  index: number;
  selected: boolean;
  onSelect: (index: number) => void;
}) {
  const first = connection.legs[0];
  const last = connection.legs[connection.legs.length - 1];
  const departure = first?.departure ?? null;
  const arrival = last?.arrival ?? null;
  const delayed = departure?.punctuality.kind === "known" && departure.punctuality.delayMin >= 2;

  return (
    <button
      type="button"
      data-testid="connection-row"
      onClick={() => onSelect(index)}
      aria-pressed={selected}
      className={cn(
        "grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 rounded-[var(--radius-field)] px-3 py-3 text-left",
        selected ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--canvas)]",
      )}
    >
      <span className="flex flex-col">
        {/* Echtzeit + Verspätung nebeneinander: "10:31 +2" */}
        <span className="flex items-baseline gap-1">
          <span className="text-[20px] font-bold leading-none text-[var(--ink)] tabular">
            {departure?.realtime ?? connection.depart ?? "–"}
          </span>
          {delayed ? (
            <span className="text-[13px] font-bold leading-none tabular" style={{ color: "var(--delay)" }}>
              +{departure?.punctuality.kind === "known" ? departure.punctuality.delayMin : 0}
            </span>
          ) : null}
        </span>
        <span data-planned className="mt-1 text-[12px] leading-none text-[var(--ink-muted)] tabular">
          {departure?.planned ?? connection.depart ?? ""}
        </span>
      </span>

      <span className="min-w-0">
        <LegBadges legs={connection.legs} />
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1">
            <Icon name="clock" size={13} />
            {durationLabel(connection)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="repeat" size={13} />
            {connection.interchange === 0 ? "direkt" : `${connection.interchange}× umsteigen`}
          </span>
          {departure?.punctuality.kind === "unknown" ? (
            <span className="text-[12px] text-[var(--ink-muted)]">Planzeit</span>
          ) : null}
          {delayed ? (
            <span className="sr-only">
              Verspätung {departure?.punctuality.kind === "known" ? departure.punctuality.delayMin : 0} Minuten
            </span>
          ) : null}
        </span>
      </span>

      <span className="flex flex-col items-end">
        <span className="text-[20px] font-bold leading-none text-[var(--ink)] tabular">
          {arrival?.realtime ?? connection.arrive ?? "–"}
        </span>
        <span className="mt-1 text-[12px] leading-none text-[var(--ink-muted)] tabular">
          {arrival?.planned ?? connection.arrive ?? ""}
        </span>
      </span>
    </button>
  );
}
