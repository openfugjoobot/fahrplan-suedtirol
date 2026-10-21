"use client";

import { useMemo } from "react";
import type { Departure } from "@/domain/departure";
import { LineBadge } from "@/components/ui/LineBadge";
import { Icon } from "@/components/ui/Icon";
import { shortLine } from "./departureView";

export interface NearbyGroup {
  stopName: string;
  departures: Departure[];
}

const PER_STOP = 3;

/**
 * Abfahrten nahegelegener Haltestellen: pro Haltestelle höchstens drei
 * Abfahrten, sortiert nach Zeit. Die Reihenfolge der Haltestellen kommt vom
 * EFA (Umkreissuche, nächste zuerst).
 */
export function groupNearby(departures: Departure[], perStop = PER_STOP): NearbyGroup[] {
  const groups = new Map<string, Departure[]>();
  for (const departure of departures) {
    const key = departure.stopName ?? "Haltestelle";
    const list = groups.get(key) ?? [];
    if (list.length < perStop) list.push(departure);
    groups.set(key, list);
  }
  return [...groups.entries()].map(([stopName, items]) => ({ stopName, departures: items }));
}

function clock(departure: Departure): string {
  return departure.realtime ?? departure.planned ?? "–";
}

/** Eine Abfahrtszeile: Zeit, Linie, Ziel, Steig. */
function DepartureRow({ departure }: { departure: Departure }) {
  const delayed = departure.punctuality.kind === "known" && departure.punctuality.delayMin >= 2;
  return (
    <li className="grid grid-cols-[auto_1fr] items-center gap-x-3 px-4 py-2">
      <div className="text-right">
        <p className="text-[16px] font-bold leading-none tabular text-[var(--ink)]">{clock(departure)}</p>
        {/* Planzeit, Verspätung direkt dahinter: "17:28 +2" — wie in Liste und Detail. */}
        {delayed && departure.planned ? (
          <p className="mt-0.5 flex items-baseline justify-end gap-1 text-[11px] leading-none tabular text-[var(--ink-muted)]">
            {departure.planned}
            <span className="font-bold" style={{ color: "var(--delay)" }}>
              +{departure.punctuality.kind === "known" ? departure.punctuality.delayMin : 0}
            </span>
          </p>
        ) : null}
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <LineBadge line={shortLine(departure.line)} product={departure.product} mot={departure.mot} icon />
          <span className="min-w-0 truncate text-[14px] text-[var(--ink)]">{departure.destination}</span>
        </div>
        {departure.platform ? (
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
            <Icon name="corner-down-right" size={11} />
            Steig {departure.platform}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Abfahrten im gemeinsamen Sheet: Haltestellen im Umkreis des Startpunkts,
 * jeweils die nächsten drei Abfahrten.
 */
export function NearbyDepartures({
  departures,
  singleStop = false,
}: {
  departures: Departure[];
  /** Alle Abfahrten gehören zu einer Haltestelle: keine Gruppenköpfe. */
  singleStop?: boolean;
}) {
  const groups = useMemo(() => {
    const grouped = groupNearby(departures, singleStop ? Number.POSITIVE_INFINITY : PER_STOP);
    return grouped;
  }, [departures, singleStop]);

  if (groups.length === 0) {
    return (
      <p className="px-4 py-6 text-[13px] text-[var(--ink-muted)]">Keine Abfahrten in der nächsten Zeit.</p>
    );
  }

  return (
    <div className="divide-y divide-[var(--line)]">
      {groups.map((group) => (
        <section key={group.stopName} aria-label={`Abfahrten ${group.stopName}`}>
          {!singleStop && (
            <p className="bg-[var(--canvas)] px-4 py-1.5 text-[12px] font-semibold text-[var(--ink-muted)]">
              {group.stopName}
            </p>
          )}
          <ul>
            {group.departures.map((departure, index) => (
              <DepartureRow key={`${departure.line}-${departure.planned}-${index}`} departure={departure} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
