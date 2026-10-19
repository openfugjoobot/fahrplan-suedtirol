"use client";

import { useState } from "react";
import type { Stop } from "@/domain/stop";
import { useDepartures } from "@/hooks/useDepartures";
import { StopCombobox } from "@/components/search/StopCombobox";
import { PunctualityLabel, StatusDot } from "@/components/ui/StatusDot";

/** EFA names long-distance trains "R 17149 Treno regionale"; show the number. */
function shortLine(line: string): string {
  const match = /^([A-Z]{0,3}\s?\d+[A-Z]?)/.exec(line);
  return (match ? match[1] : line).trim() || "—";
}

export function DepartureMonitor() {
  const [stop, setStop] = useState<Stop | null>(null);
  const { data, error, isFetching } = useDepartures(stop?.id ?? null);

  return (
    <section aria-label="Abfahrten" className="flex w-full max-w-[420px] flex-col overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-panel)]">
      <header className="border-b border-[var(--color-border)] px-4 py-3">
        <h2 className="text-[15px] font-bold text-[var(--color-text-strong)]">
          {data?.stop ?? stop?.name ?? "Abfahrten"}
        </h2>
        <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
          {data ? `${data.departures.length} Abfahrten · aktualisiert alle 30 s` : "Haltestelle wählen"}
        </p>
      </header>

      <div className="p-3">
        <StopCombobox label="Haltestelle" placeholder="Haltestelle eingeben" value={stop} onChange={setStop} />
      </div>

      {error && <p className="px-4 pb-4 text-sm text-[var(--color-red)]">{(error as Error).message}</p>}
      {isFetching && !data && <p className="px-4 pb-4 text-sm text-[var(--color-text-muted)]">Lade Abfahrten…</p>}

      {data && (
        <ul className="max-h-[60vh] overflow-y-auto">
          {data.departures.map((departure, index) => (
            <li key={`${departure.line}-${departure.planned}-${index}`} className="grid grid-cols-[52px_1fr_auto] items-start gap-3 border-b border-[#ececec] px-4 py-2.5 last:border-b-0">
              <span className="text-base font-bold tabular-nums text-[var(--color-text-strong)]">
                {departure.realtime ?? departure.planned ?? "–"}
              </span>
              <span className="min-w-0">
                <span className="mr-2 inline-block rounded bg-[var(--color-brand)] px-2 py-0.5 text-xs font-bold text-white">
                  {shortLine(departure.line)}
                </span>
                <span className="text-sm text-[var(--color-text-strong)]">{departure.destination}</span>
              </span>
              <span className="whitespace-nowrap text-xs">
                <StatusDot punctuality={departure.punctuality} /> <PunctualityLabel punctuality={departure.punctuality} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
