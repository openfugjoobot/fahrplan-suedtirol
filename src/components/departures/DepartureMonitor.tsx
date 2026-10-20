"use client";

import { useMemo, useState } from "react";
import type { Stop } from "@/domain/stop";
import { useDepartures } from "@/hooks/useDepartures";
import { StopCombobox } from "@/components/search/StopCombobox";
import { PunctualityLabel } from "@/components/ui/StatusDot";
import { LineBadge } from "@/components/ui/LineBadge";
import { Icon } from "@/components/ui/Icon";
import { shortLine, sortDepartures } from "./departureView";

/**
 * Abfahrtsmonitor als schwebende Fläche über der Karte.
 * Zeiten dominieren, Verspätung steht als +N daneben, Planzeit bleibt sichtbar.
 */
export function DepartureMonitor() {
  const [stop, setStop] = useState<Stop | null>(null);
  const { data, error, isFetching } = useDepartures(stop?.id ?? null);

  const departures = useMemo(() => (data ? sortDepartures(data.departures) : []), [data]);

  return (
    <section
      aria-label="Abfahrten"
      className="flex w-full flex-col overflow-hidden rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)] md:w-[420px]"
    >
      <header className="border-b border-[var(--line)] px-4 py-3">
        <h2 className="font-[family-name:var(--font-display)] text-[17px] font-semibold text-[var(--ink)]">
          {data?.stop ?? stop?.name ?? "Abfahrten"}
        </h2>
        <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
          {data ? `${departures.length} Abfahrten · aktualisiert alle 30 s` : "Haltestelle wählen"}
        </p>
      </header>

      <div className="p-3">
        <StopCombobox label="Haltestelle" placeholder="Haltestelle eingeben" value={stop} onChange={setStop} />
      </div>

      {error && <p className="px-4 pb-4 text-[13px] text-[var(--cancel)]">{(error as Error).message}</p>}
      {isFetching && !data && <p className="px-4 pb-4 text-[13px] text-[var(--ink-muted)]">Lade Abfahrten…</p>}
      {data && departures.length === 0 && (
        <p className="px-4 pb-4 text-[13px] text-[var(--ink-muted)]">Keine Abfahrten in der nächsten Zeit.</p>
      )}

      {departures.length > 0 && (
        <ul className="max-h-[var(--list-max-mobile)] overflow-y-auto">
          {departures.map((departure, index) => {
            const delayed = departure.punctuality.kind === "known" && departure.punctuality.delayMin >= 2;
            const minutesAway = departure.countdownMin;

            return (
              <li
                key={`${departure.line}-${departure.planned}-${index}`}
                className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 border-b border-[var(--line)] px-4 py-2.5 last:border-b-0"
              >
                <div className="text-right">
                  <p className="text-[17px] font-bold leading-none tabular text-[var(--ink)]">
                    {departure.realtime ?? departure.planned ?? "–"}
                  </p>
                  {delayed && departure.planned ? (
                    <p className="mt-1 text-[11px] leading-none tabular text-[var(--ink-muted)]">{departure.planned}</p>
                  ) : null}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <LineBadge line={shortLine(departure.line)} product={departure.product} mot={departure.mot} icon />
                    <span className="min-w-0 truncate text-[14px] text-[var(--ink)]">{departure.destination}</span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                    {departure.platform ? (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <Icon name="corner-down-right" size={11} />
                          Steig {departure.platform}
                        </span>
                        {" · "}
                      </>
                    ) : (
                      ""
                    )}
                    {departure.punctuality.kind === "unknown" ? "Planzeit" : <PunctualityLabel punctuality={departure.punctuality} />}
                  </p>
                </div>

                <div className="whitespace-nowrap text-right text-[12px] text-[var(--ink-muted)] tabular">
                  {typeof minutesAway === "number" ? (minutesAway <= 0 ? "jetzt" : `${minutesAway} min`) : ""}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
