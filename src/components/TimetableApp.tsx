"use client";

import { useCallback, useEffect, useState } from "react";
import type { Connection } from "@/domain/connection";
import type { MapPin } from "@/domain/mapPin";
import type { Stop } from "@/domain/stop";
import { AppShell, type Tab } from "@/components/shell/AppShell";
import { SearchPanel, type SearchFormValue } from "@/components/search/SearchPanel";
import { ConnectionList } from "@/components/results/ConnectionList";
import { DetailRail } from "@/components/detail/DetailRail";
import { DepartureMonitor } from "@/components/departures/DepartureMonitor";
import { MessageList } from "@/components/messages/MessageList";
import { MapView } from "@/components/map/MapView";
import { BusyBar } from "@/components/ui/BusyBar";
import { useConnectionPage, useConnectionSearch } from "@/hooks/useConnections";
import { useIsMobile } from "@/hooks/useIsMobile";
import { cn } from "@/lib/cn";

const EMPTY: SearchFormValue | null = null;

export function TimetableApp() {
  const isMobile = useIsMobile();
  const [tab, setTab] = useState<Tab>("verbindung");
  const [form, setForm] = useState<SearchFormValue | null>(EMPTY);
  const [selected, setSelected] = useState<{ connection: Connection; index: number } | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [pins, setPins] = useState<MapPin[]>([]);
  const [layer, setLayer] = useState<"standard" | "satellite" | "topographic" | "contrast">("standard");

  const search = useConnectionSearch();
  const page = useConnectionPage();

  const runSearch = useCallback(
    (value: SearchFormValue) => {
      if (!value.from || !value.to) return;
      setShowResult(true);
      setSelected(null);
      search.mutate({
        from: value.from.id,
        to: value.to.id,
        via: value.via?.id ?? null,
        date: value.date.replaceAll("-", ""),
        time: value.time.replace(":", ""),
        arrival: value.arrival,
        options: value.options,
      });
    },
    [search],
  );

  const goPage = (direction: "prev" | "next") => {
    const session = search.data?.session;
    if (!session) return;
    page.mutate(
      { session: session.sessionId, requestId: session.requestId, direction },
      { onSuccess: (connections) => { if (connections.length) setSelected(null); } },
    );
  };

  // deep link: /?from=&to= preselects a shared search
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const from = params.get("from");
    const to = params.get("to");
    if (from && to) {
      document.dispatchEvent(new CustomEvent("sta:set-tab", { detail: "verbindung" }));
    }
  }, []);

  const connections = page.data ?? search.data?.connections ?? [];
  const mapStops: Stop[] = form ? [form.from, form.to, form.via].filter((stop): stop is Stop => Boolean(stop)) : [];
  const route = selected?.connection ?? connections[0] ?? null;

  return (
    <AppShell tab={tab} onTabChange={setTab}>
      {tab === "meldungen" ? (
        <MessageList />
      ) : (
        <div className="relative h-[calc(100dvh-var(--bar-height)-var(--bar-height-mobile))] md:h-[calc(100dvh-var(--bar-height)*2)]">
          <div className="absolute inset-0 z-0">
            <MapView stops={mapStops} connection={route} pins={tab === "abfahrten" ? pins : []} layer={layer} onPickPin={(pin) => setPins((current) => current.concat(pin))} />
          </div>

          <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
            {([
              ["standard", "Standard"],
              ["satellite", "Satellit"],
              ["topographic", "Topografisch"],
              ["contrast", "Kontrast"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={layer === id}
                onClick={() => setLayer(id)}
                className={cn(
                  "rounded-md border bg-white px-2 py-1 text-xs shadow-[var(--shadow-panel)]",
                  layer === id ? "border-[var(--color-brand)] font-semibold text-[var(--color-brand)]" : "border-[var(--color-border)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "verbindung" && (
            <>
              <SearchPanel onChange={setForm} onSearch={runSearch} />

              {(search.isPending || page.isPending) && <BusyBar />}

              {showResult && search.isError && (
                <div className="absolute right-4 top-16 z-30 max-w-sm rounded-[var(--radius-card)] border border-[var(--color-red)] bg-[#fdf1f2] px-4 py-3 text-sm text-[var(--color-red)]">
                  {(search.error as Error).message}
                </div>
              )}

              {showResult && search.data && (
                <div className="absolute inset-x-0 bottom-0 z-30 flex max-h-[70dvh] gap-3 p-0 md:inset-auto md:bottom-auto md:left-[420px] md:top-5 md:max-h-[calc(100%-2.5rem)] md:p-0">
                  <div className="flex w-full gap-3 md:w-auto">
                    <ConnectionList
                      origin={search.data.origin}
                      destination={search.data.destination}
                      connections={connections}
                      selectedIndex={selected?.index ?? null}
                      onSelect={(connection, index) => setSelected({ connection, index })}
                      onNewSearch={() => { setShowResult(false); setSelected(null); }}
                      onRefresh={() => form && runSearch(form)}
                      onPage={goPage}
                      paging={page.isPending}
                    />
                    {selected && !isMobile && (
                      <DetailRail connection={selected.connection} onClose={() => setSelected(null)} />
                    )}
                  </div>
                </div>
              )}

              {selected && isMobile && (
                <div className="fixed inset-x-0 bottom-0 z-40 max-h-[82dvh] overflow-y-auto p-2">
                  <DetailRail connection={selected.connection} onClose={() => setSelected(null)} />
                </div>
              )}
            </>
          )}

          {tab === "abfahrten" && (
            <div className={cn("absolute inset-x-0 bottom-0 z-20 p-0", "md:inset-auto md:left-4 md:top-5")}>
              <DepartureMonitor />
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
