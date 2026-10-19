"use client";

import { useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { Icon } from "@/components/ui/Icon";
import { PunctualityLabel } from "@/components/ui/StatusDot";
import { LineBadge } from "@/components/ui/LineBadge";

function LinePill({ leg }: { leg: Leg }) {
  return <LineBadge line={leg.line} product={leg.product} mot={leg.mot} />;
}

function StopRow({ name, platform, clock, planned, punctuality }: {
  name: string;
  platform: string | null;
  clock: string | null;
  planned?: string | null;
  punctuality?: Parameters<typeof PunctualityLabel>[0]["punctuality"];
}) {
  const delayed = punctuality?.kind === "known" && punctuality.delayMin >= 2;
  return (
    <div className="flex items-start justify-between gap-2.5 py-1.5">
      <div className="min-w-0">
        <div className="break-words text-[15px] font-semibold text-[var(--ink)]">{name}</div>
        {platform && <div className="text-[12px] text-[var(--ink-muted)]">Gleis {platform}</div>}
        {punctuality && <div className="text-[12px]"><PunctualityLabel punctuality={punctuality} /></div>}
      </div>
      <div className="whitespace-nowrap text-right">
        <div className="text-[15px] font-bold tabular text-[var(--ink)]">{clock ?? "–"}</div>
        {delayed && planned && <div className="text-[12px] tabular text-[var(--ink-muted)]">{planned}</div>}
      </div>
    </div>
  );
}

/**
 * Detail view: one continuous rail through every leg, markers per stop and an
 * expandable intermediate stop list.
 */
export function DetailRail({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  const [showStops, setShowStops] = useState(false);
  const totalIntermediate = connection.legs.reduce((sum, leg) => sum + leg.intermediate.length, 0);

  return (
    <section
      role="dialog"
      aria-label="Verbindungsdetails"
      className="pointer-events-auto flex max-h-full w-full flex-col overflow-y-auto rounded-[var(--radius-sheet)] bg-white p-4 shadow-[var(--shadow-sheet)] md:w-[330px]"
    >
      <button type="button" onClick={onClose} aria-label="Details schließen" className="self-end text-2xl leading-none">
        ×
      </button>

      <div className="mb-3 flex items-baseline gap-2">
        <p className="text-[20px] font-bold tabular text-[var(--ink)]">
          {connection.depart} – {connection.arrive}
        </p>
        <p className="text-[13px] text-[var(--ink-muted)]">
          {connection.duration.replace(/^00:/, "").replace(/^0/, "")} min · {connection.interchange}× umsteigen
        </p>
      </div>

      <div>
        {connection.legs.map((leg, index) => (
          <div key={index} className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-2.5">
            <div className="relative flex justify-center">
              <span className="absolute inset-y-0 w-[3px] rounded bg-[var(--ink)]" />
              <span className="relative mt-2 size-2.5 rounded-full border-2 border-[var(--ink)] bg-white" />
            </div>
            <StopRow
              name={leg.departure?.name ?? "–"}
              platform={leg.departure?.platform ?? null}
              clock={leg.departure?.realtime ?? leg.departure?.planned ?? null}
              planned={leg.departure?.planned}
              punctuality={leg.departure?.punctuality}
            />

            <div className="relative flex justify-center">
              <span className="absolute inset-y-0 w-[3px] rounded bg-[var(--ink)]" />
            </div>
            <div className="my-1.5 rounded bg-[var(--canvas)] px-3 py-2.5">
              <div className="mb-1 flex items-center gap-2">
                <LinePill leg={leg} />
                <span className="text-xs text-[var(--ink-muted)]">{leg.product}</span>
              </div>
              <div className="text-sm font-semibold text-[var(--ink)]">{leg.destination || "–"}</div>
              <div className="mt-1 text-xs text-[var(--ink-muted)]">Fahrtdauer {leg.durationMin} min · {leg.intermediate.length} Zwischenhalte</div>
            </div>

            <div className="relative flex justify-center">
              <span className="absolute bottom-1/2 top-0 w-[3px] rounded bg-[var(--ink)]" />
              <span className="relative mb-2 mt-[calc(100%-0.5rem)] size-2.5 rounded-full border-2 border-[var(--brand)] bg-white" />
            </div>
            <StopRow
              name={leg.arrival?.name ?? "–"}
              platform={leg.arrival?.platform ?? null}
              clock={leg.arrival?.realtime ?? leg.arrival?.planned ?? null}
              planned={leg.arrival?.planned}
            />
          </div>
        ))}
      </div>

      {totalIntermediate > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowStops((previous) => !previous)}
            className="mt-2 flex items-center gap-1.5 border-y border-[var(--line)] py-2 pl-6 text-left text-sm font-semibold text-[var(--brand)]"
          >
            <Icon name={showStops ? "minus" : "plus"} size={14} />
            {totalIntermediate} Zwischenhalte {showStops ? "verbergen" : "anzeigen"}
          </button>
          {showStops && (
            <ul className="pb-2 pl-2 pt-1">
              {connection.legs.flatMap((leg) => leg.intermediate).map((name, index) => (
                <li key={`${name}-${index}`} className="flex items-center gap-2 py-0.5 text-sm">
                  <span className="size-1.5 rounded-full border border-[var(--ink-muted)]" />
                  {name}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
