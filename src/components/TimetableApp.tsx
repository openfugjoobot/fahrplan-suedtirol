"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Connection } from "@/domain/connection";
import type { Stop } from "@/domain/stop";
import { AppShell, type Tab } from "@/components/shell/AppShell";
import { SearchSheet, type SearchFormValue } from "@/components/search/SearchSheet";
import { ConnectionList } from "@/components/results/ConnectionList";
import { appendUnique } from "@/components/results/appendUnique";
import { shiftTime } from "@/components/results/shiftTime";
import { DetailRail } from "@/components/detail/DetailRail";
import { DepartureMonitor } from "@/components/departures/DepartureMonitor";
import { MessageList } from "@/components/messages/MessageList";
import { MapView } from "@/components/map/MapView";
import type { RouteStop } from "@/components/map/partitionStops";
import type { MapStop } from "@/components/map/toMapStops";
import { BusyBar } from "@/components/ui/BusyBar";
import { useConnectionSearch } from "@/hooks/useConnections";
import { useIsMobile } from "@/hooks/useIsMobile";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/Icon";

/** Kartenstil je Knopf — Label bleibt als aria-label. */
const LAYER_ICONS: Record<"standard" | "satellite" | "topographic" | "contrast", IconName> = {
  standard: "map",
  satellite: "globe",
  topographic: "layers",
  contrast: "circle-dot",
};

const EMPTY: SearchFormValue | null = null;

export function TimetableApp() {
  const isMobile = useIsMobile();
  const [tab, setTab] = useState<Tab>("verbindung");
  const [form, setForm] = useState<SearchFormValue | null>(EMPTY);
  const [selected, setSelected] = useState<{ connection: Connection; index: number } | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [layer, setLayer] = useState<"standard" | "satellite" | "topographic" | "contrast">("standard");
  // showResult in die Messung einbeziehen: das Zeit-Panel der Maske öffnet
  // sich erst mit der Suche, deshalb ist die Karte vorher kleiner.
  const search = useConnectionSearch();
  const [extra, setExtra] = useState<Connection[]>([]);

  const runSearch = useCallback(
    (value: SearchFormValue) => {
      if (!value.from || !value.to) return;
      setShowResult(true);
      setSelected(null);
      setExtra([]);
      shiftMinutes.current = 0;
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

  /**
   * Früher/Später ohne EFA-Session: neue Suche mit um 30 Minuten
   * verschobener Abfahrtszeit.
   *
   * „Später" hängt an die bestehende Liste an (dedupliziert, sortiert),
   * „Früher" ersetzt sie durch den früheren Ausschnitt — sonst bliebe die
   * Liste stehen und der Knopf wirkte ohne Effekt.
   */
  const shiftMinutes = useRef(0);

  const goPage = (direction: "prev" | "next") => {
    const current = form;
    if (!current?.from || !current.to) return;

    shiftMinutes.current += direction === "next" ? 30 : -30;

    let base = current.time;
    let remaining = Math.abs(shiftMinutes.current);
    const sign = Math.sign(shiftMinutes.current) || 1;
    while (remaining > 0) {
      const step = Math.min(remaining, 720);
      base = shiftTime(base, sign * step).time;
      remaining -= step;
    }

    setSelected(null);
    search.mutate(
      {
        from: current.from.id,
        to: current.to.id,
        via: current.via?.id ?? null,
        date: current.date.replaceAll("-", ""),
        time: base.replace(":", ""),
        arrival: current.arrival,
        options: current.options,
      },
      {
        onSuccess: (result) => {
          if (direction === "next") {
            const baseList = extra.length ? extra : (search.data?.connections ?? []);
            setExtra(appendUnique(baseList, result.connections));
          } else {
            setExtra(result.connections);
          }
        },
      },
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

  const base = search.data?.connections ?? [];
  const connections = extra.length ? appendUnique(base, extra) : base;

  // Halte der offenen Verbindung (Start, Umstieg, Ziel) als Zuordnungspunkte
  // für die Karte: dort werden sie hervorgehoben, der Rest gedämpft.
  const routeStops = (connection: Connection | null): RouteStop[] => {
    if (!connection) return [];
    return connection.legs.flatMap((leg) => [
      { id: null, coords: leg.departure?.coords ?? null },
      { id: null, coords: leg.arrival?.coords ?? null },
    ]);
  };

  const toMapStop = (stop: Stop | null | undefined): MapStop | null => {
    if (!stop?.coords) return null;
    const [lon, lat] = stop.coords.split(",").map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return { id: stop.id, name: stop.name, place: stop.place ?? "", lat, lon };
  };

  const activeStops = [form?.from, form?.to, form?.via]
    .map(toMapStop)
    .filter((stop): stop is MapStop => Boolean(stop));
  const route = selected?.connection ?? connections[0] ?? null;
  // Hervorgehoben wird die offene Verbindung: ihre Halte kommen über die
  // Koordinaten an MapView (die Legs tragen keine Haltestellen-IDs).
  const activeIds = [form?.from?.id, form?.to?.id, form?.via?.id];

  return (
    <AppShell
      tab={tab}
      onTabChange={setTab}
      map={
        <MapView
          activeStops={activeStops}
          activeIds={activeIds}
          routeStops={routeStops(route)}
          connection={route}
          layer={layer}
          onSetStop={(kind, stop) => {
            const picked: Stop = { id: stop.id, name: stop.name, place: stop.place, coords: `${stop.lon},${stop.lat}` };
            const now = new Date();
            setForm((current) => ({
              from: kind === "start" ? picked : (current?.from ?? null),
              to: kind === "target" ? picked : (current?.to ?? null),
              via: current?.via ?? null,
              date: current?.date ?? now.toISOString().slice(0, 10),
              time: current?.time ?? now.toTimeString().slice(0, 5),
              arrival: current?.arrival ?? false,
              options: current?.options ?? {},
            }));
          }}
        />
      }
    >
      {tab === "meldungen" ? (
        <MessageList />
      ) : (
        <div className="pointer-events-none relative h-full [&>*]:pointer-events-auto">

          <div className="absolute right-3 top-3 z-20 hidden flex-col gap-1.5 md:flex">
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
                title={label}
                aria-label={label}
                className={cn(
                  "grid size-9 place-items-center rounded-md border bg-white shadow-[var(--shadow-panel)]",
                  layer === id ? "border-[var(--color-brand)] text-[var(--color-brand)]" : "border-[var(--color-border)] text-[var(--ink-muted)]",
                )}
              >
                <Icon name={LAYER_ICONS[id]} size={17} />
              </button>
            ))}
          </div>

          {tab === "verbindung" && (
            <>
              {/*
                Desktop: Suchkarte und Ergebnisliste in EINER Spalte untereinander.
                Der Abstand entsteht damit im Layout statt aus einer Messung — die
                Liste kann die Maske nicht mehr überdecken.
                Mobil: die Suchkarte verschwindet, die Liste liegt unten.
              */}
              <div className="md:absolute md:left-6 md:top-4 md:flex md:w-[420px] md:flex-col md:gap-3">
                <div className={cn(showResult && search.data && isMobile && "hidden")}>
                  <SearchSheet onChange={setForm} onSubmit={runSearch} />
                </div>

              {search.isPending && <BusyBar />}

              {showResult && search.isError && (
                <div className="absolute right-4 top-16 z-30 max-w-sm rounded-[var(--radius-card)] border border-[var(--color-red)] bg-[var(--delay-soft)] px-4 py-3 text-sm text-[var(--color-red)]">
                  {(search.error as Error).message}
                </div>
              )}

              {showResult && search.data && (
                <div
                  className={cn(
                    "z-30 flex gap-3 p-0",
                    "absolute inset-x-0 bottom-0 max-h-[70dvh] p-2",
                    // Desktop: fließt in der Spalte unter der Karte, Höhe bleibt im Fenster.
                    "md:static md:max-h-min md:p-0",
                    selected && isMobile && "hidden",
                  )}
                >
                  <div className="flex w-full flex-col gap-3">
                    <ConnectionList
                      fullWidth
                      origin={search.data.origin}
                      destination={search.data.destination}
                      connections={connections}
                      selectedIndex={selected?.index ?? null}
                      onSelect={(connection, index) => setSelected({ connection, index })}
                      onNewSearch={() => { setShowResult(false); setSelected(null); }}
                      onRefresh={() => form && runSearch(form)}
                      onPage={goPage}
                      paging={search.isPending}
                    />
                    {selected && !isMobile && (
                      <div className="absolute left-[440px] top-0">
                        <DetailRail
                          connection={selected.connection}
                          onClose={() => setSelected(null)}
                          shareContext={
                            form
                              ? { from: form.from, to: form.to, date: form.date, time: form.time, arrival: form.arrival }
                              : undefined
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
              </div>

              {selected && isMobile && (
                <div className="fixed inset-x-0 bottom-0 z-40 max-h-[calc(100dvh-var(--bar-height-mobile)-56px)] overflow-hidden">
                  <DetailRail
                          connection={selected.connection}
                          onClose={() => setSelected(null)}
                          shareContext={
                            form
                              ? { from: form.from, to: form.to, date: form.date, time: form.time, arrival: form.arrival }
                              : undefined
                          }
                        />
                </div>
              )}

              {/* Mobil: Weg zurück zur Trefferliste. */}
              {selected && isMobile && (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="fixed inset-x-3 top-[calc(var(--bar-height-mobile)+6px)] z-50 h-11 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] text-[14px] font-semibold text-[var(--brand)] shadow-[var(--shadow-sheet)]"
                >
                  Zurück zur Liste
                </button>
              )}
            </>
          )}

          {tab === "abfahrten" && (
            <div className="absolute inset-x-2 top-2 z-20 md:inset-auto md:left-6 md:top-4 md:w-[420px]">
              <DepartureMonitor />
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
