"use client";

import { useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { Icon } from "@/components/ui/Icon";
import { PunctualityLabel } from "@/components/ui/StatusDot";

function LinePill({ leg }: { leg: Leg }) {
  return (
    <span className="rounded bg-[var(--color-text-strong)] px-2 py-0.5 text-xs font-bold text-white">
      {leg.line || "Fußweg"}
    </span>
  );
}

function StopRow({ name, platform, clock, punctuality }: { name: string; platform: string | null; clock: string | null; punctuality?: Parameters<typeof PunctualityLabel>[0]["punctuality"] }) {
  return (
    <div className="flex items-start justify-between gap-2.5 py-1.5">
      <div className="min-w-0">
        <div className="break-words text-sm font-bold text-[var(--color-text-strong)]">{name}</div>
        {platform && <div className="text-xs text-[var(--color-text-muted)]">Gleis {platform}</div>}
        {punctuality && <div className="text-xs"><PunctualityLabel punctuality={punctuality} /></div>}
      </div>
      <div className="whitespace-nowrap text-sm font-bold tabular-nums text-[var(--color-text-strong)]">{clock ?? "–"}</div>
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
      className="pointer-events-auto flex max-h-full w-full flex-col overflow-y-auto rounded-[var(--radius-card)] bg-white p-4 shadow-[var(--shadow-panel)] md:w-[330px]"
    >
      <button type="button" onClick={onClose} aria-label="Details schließen" className="self-end text-2xl leading-none">
        ×
      </button>

      <h2 className="mb-3 text-sm font-bold text-[var(--color-text-strong)]">
        {connection.depart} – {connection.arrive} · {connection.duration}
      </h2>

      <div>
        {connection.legs.map((leg, index) => (
          <div key={index} className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-2.5">
            <div className="relative flex justify-center">
              <span className="absolute inset-y-0 w-[3px] rounded bg-[var(--color-text-strong)]" />
              <span className="relative mt-2 size-2.5 rounded-full border-2 border-[var(--color-text-strong)] bg-white" />
            </div>
            <StopRow
              name={leg.departure?.name ?? "–"}
              platform={leg.departure?.platform ?? null}
              clock={leg.departure?.realtime ?? leg.departure?.planned ?? null}
              punctuality={leg.departure?.punctuality}
            />

            <div className="relative flex justify-center">
              <span className="absolute inset-y-0 w-[3px] rounded bg-[var(--color-text-strong)]" />
            </div>
            <div className="my-1.5 rounded bg-[var(--color-surface-alt)] px-3 py-2.5">
              <div className="mb-1 flex items-center gap-2">
                <LinePill leg={leg} />
                <span className="text-xs text-[var(--color-text-muted)]">{leg.product}</span>
              </div>
              <div className="text-sm font-semibold text-[var(--color-text-strong)]">{leg.destination || "–"}</div>
              <div className="mt-1 text-xs text-[var(--color-text)]">Fahrtdauer {leg.durationMin} min · {leg.intermediate.length} Zwischenhalte</div>
            </div>

            <div className="relative flex justify-center">
              <span className="absolute bottom-1/2 top-0 w-[3px] rounded bg-[var(--color-text-strong)]" />
              <span className="relative mb-2 mt-[calc(100%-0.5rem)] size-2.5 rounded-full border-2 border-[var(--color-brand)] bg-white" />
            </div>
            <StopRow
              name={leg.arrival?.name ?? "–"}
              platform={leg.arrival?.platform ?? null}
              clock={leg.arrival?.realtime ?? leg.arrival?.planned ?? null}
            />
          </div>
        ))}
      </div>

      {totalIntermediate > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowStops((previous) => !previous)}
            className="mt-2 flex items-center gap-1.5 border-y border-[var(--line)] py-2 pl-6 text-left text-sm font-semibold text-[var(--color-brand)]"
          >
            <Icon name={showStops ? "minus" : "plus"} size={14} />
            {totalIntermediate} Zwischenhalte {showStops ? "verbergen" : "anzeigen"}
          </button>
          {showStops && (
            <ul className="pb-2 pl-2 pt-1">
              {connection.legs.flatMap((leg) => leg.intermediate).map((name, index) => (
                <li key={`${name}-${index}`} className="flex items-center gap-2 py-0.5 text-sm">
                  <span className="size-1.5 rounded-full border border-[var(--color-text-muted)]" />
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
