"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Connection } from "@/domain/connection";
import type { Stop } from "@/domain/stop";
import { AppShell, type Tab } from "@/components/shell/AppShell";
import { SearchSheet, type SearchFormValue } from "@/components/search/SearchSheet";
import { ConnectionList } from "@/components/results/ConnectionList";
import { appendUnique } from "@/components/results/appendUnique";
import { shiftTime } from "@/components/results/shiftTime";
import { DetailRail } from "@/components/detail/DetailRail";
import { MessageList } from "@/components/messages/MessageList";
import { MapView } from "@/components/map/MapView";
import type { MapStop } from "@/components/map/toMapStops";
import { BusyBar } from "@/components/ui/BusyBar";
import { DragSheet } from "@/components/ui/DragSheet";
import { useConnectionSearch } from "@/hooks/useConnections";
import { useDepartures } from "@/hooks/useDepartures";
import { sortDepartures } from "@/components/departures/departureView";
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

/** Stufen-Anteile wie in DragSheet (peek 35 %, half 62 %, full 100 %). */
function snapRatio(snap: "peek" | "half" | "full"): number {
  return snap === "peek" ? 0.35 : snap === "half" ? 0.62 : 1;
}

/** Verfügbare Sheet-Höhe mobil: Fenster minus Topbar und 56 px Luft. */
function sheetMaxMobile(): number {
  if (typeof window === "undefined") return 0;
  return Math.max(0, window.innerHeight - 52 - 56);
}

export function TimetableApp() {
  const isMobile = useIsMobile();
  const [tab, setTab] = useState<Tab>("verbindung");
  const [form, setForm] = useState<SearchFormValue | null>(EMPTY);
  const [selected, setSelected] = useState<{ connection: Connection; index: number } | null>(null);
  const [showResult, setShowResult] = useState(false);
  // Mobil: Suchmaske auf eine Zeile reduziert, sobald man auf die Karte tippt.
  // Mobil startet die Suchmaske zugeklappt; Tipp auf den Pfeil öffnet sie.
  const [searchCompact, setSearchCompact] = useState(true);
  // Mobil: Stufen der Sheets. Ergebnis Suche -> "half", Kartenklick -> "peek".
  const [listSnap, setListSnap] = useState<"peek" | "half" | "full">("half");
  const [detailSnap, setDetailSnap] = useState<"peek" | "half" | "full">("half");
  // Höhe, die das offene Sheet unten belegt — die Karte zentriert darin nicht.
  const [sheetInset, setSheetInset] = useState(0);
  const [layer, setLayer] = useState<"standard" | "satellite" | "topographic" | "contrast">("standard");
  // showResult in die Messung einbeziehen: das Zeit-Panel der Maske öffnet
  // sich erst mit der Suche, deshalb ist die Karte vorher kleiner.
  const search = useConnectionSearch();
  // Nur Start gewählt: Abfahrten. Bei gesuchter Haltestelle genau diese,
  // bei Adresse/Straße/POI die Haltestellen im Umkreis der Koordinate.
  const start = form?.from ?? null;
  const isStopPick = Boolean(start) && (!start?.kind || start.kind === "stop");
  const nearby = useDepartures(
    isStopPick ? start?.id ?? null : null,
    isStopPick ? null : start?.coords ?? null,
    500,
    // Eine gewählte Haltestelle: mehr Abfahrten (bis 50 laut API).
    isStopPick ? 50 : 60,
  );
  const nearbyDepartures = useMemo(
    () => (nearby.data ? sortDepartures(nearby.data.departures) : []),
    [nearby.data],
  );
  // Abfahrtsmodus: Start gesetzt, Ziel leer.
  const departuresMode = Boolean(form?.from) && !form?.to;
  const [extra, setExtra] = useState<Connection[]>([]);

  const runSearch = useCallback(
    (value: SearchFormValue) => {
      if (!value.from || !value.to) return;
      // Mobil: Tastatur schließen, sobald eine Suche ausgelöst wurde.
      if (typeof document !== "undefined") {
        const active = document.activeElement as HTMLElement | null;
        if (active && typeof active.blur === "function") active.blur();
      }
      setShowResult(true);
      setSelected(null);
      // Nach einer Suche: Maske klappt zu, Liste halb, Details halb.
      setSearchCompact(true);
      setListSnap("half");
      setDetailSnap("half");
      setSheetInset(Math.round(sheetMaxMobile() * snapRatio("half")));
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
  // Nur noch die Start/Ziel-Haltestellen werden als Auswahl-Marker gesetzt.
  const activeIds = [form?.from?.id, form?.to?.id, form?.via?.id];

  return (
    <AppShell
      tab={tab}
      onTabChange={setTab}
      map={
        <MapView
          activeStops={activeStops}
          activeIds={activeIds}
          connection={route}
          focusPoint={departuresMode ? form?.from?.coords ?? null : null}
          focusZoom={departuresMode ? 15 : undefined}
          layer={layer}
          onMapClick={() => {
            if (!isMobile) return;
            // Egal welcher Zustand: Karte antippen heißt alles klein + Suche zu.
            setSearchCompact(true);
            setListSnap("peek");
            setDetailSnap("peek");
          }}
          bottomInset={isMobile ? sheetInset : undefined}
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
        <div
          className="pointer-events-none relative h-full [&>*]:pointer-events-auto"
          data-search-open={isMobile && !searchCompact ? "true" : "false"}
        >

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
                Mobil: Suchmaske oben (zugeklappt), Sheets unten — sie
                überdecken sich nicht.
              */}
              <div className="md:absolute md:left-6 md:top-4 md:flex md:w-[420px] md:flex-col md:gap-3">
                <div>
                  <SearchSheet
                  // Kontrolliert: was in form steht, steht in den Feldern.
                  initial={form ?? undefined}
                  onChange={(value) => {
                    setForm(value);
                    // Moduswechsel: neue Suche verwerfen, damit Liste/Abfahrten
                    // nicht die alten Treffer weiterzeigen.
                    setSelected(null);
                    if (!value.to || !value.from) setShowResult(value.to === null && Boolean(value.from));
                  }}
                  // Abfahrten verhalten sich wie Verbindungen: nach dem Auslösen
                  // klappt die Maske zu, die Liste geht auf half.
                  onTriggered={() => {
                    // Tastatur schließen, egal ob Verbindungen oder Abfahrten.
                    const active = document.activeElement as HTMLElement | null;
                    if (active && typeof active.blur === "function") active.blur();
                    if (!isMobile) return;
                    setSearchCompact(true);
                    setShowResult(true);
                    setListSnap("half");
                    setSheetInset(Math.round(sheetMaxMobile() * snapRatio("half")));
                  }}
                  onSubmit={runSearch}
                  compact={isMobile && searchCompact}
                  // Tipp auf die Maske klappt sie auf; alle Sheets gehen auf peek,
                  // damit sich Suche und Liste nicht überdecken.
                  onExpandRequest={() => {
                    setSearchCompact(false);
                    setListSnap("peek");
                    setDetailSnap("peek");
                  }}
                />
                </div>

              {search.isPending && <BusyBar />}

              {showResult && search.isError && (
                <div className="absolute right-4 top-16 z-30 max-w-sm rounded-[var(--radius-card)] border border-[var(--color-red)] bg-[var(--delay-soft)] px-4 py-3 text-sm text-[var(--color-red)]">
                  {(search.error as Error).message}
                </div>
              )}

              {(showResult && (search.data || departuresMode)) && (
                <DragSheet
                  snap={listSnap}
                  // Kein Griff: die Kopfzeile soll bündig an der Sheet-Kante sitzen
                  // (gleiche Optik wie die Details).
                  handle={false}
                  onSnapChange={(snap) => {
                    if (!isMobile) return;
                    if (!selected) setSheetInset(Math.round(sheetMaxMobile() * snapRatio(snap)));
                  }}
                  // Mit offener Maske: Tipp auf das kleine Sheet holt es auf half
                  // und klappt die Maske zu (sonst würden sich beide überdecken).
                  // Tipp auf ein gepeektes Sheet holt es immer auf half —
                  // egal ob die Maske offen oder zu ist.
                  onInteract={() => {
                    if (!isMobile) return;
                    if (listSnap === "peek") {
                      setSearchCompact(true);
                      setListSnap("half");
                    }
                  }}
                  className={cn(
                    "z-30 gap-3 p-0 md:max-h-min md:p-0",
                    // Desktop: fließt in der Spalte unter der Karte.
                    "md:relative md:!h-auto",
                    // Mobil: offene Details ersetzen die Liste.
                    selected && isMobile && "hidden",
                  )}
                >
                  {/*
                    Mobil keine Zwischenschicht (sonst rutscht die Kopfzeile um den
                    Griff-Abstand nach unten); Desktop braucht sie für die Spalte.
                  */}
                  <div className="contents md:flex md:h-full md:min-h-0 md:w-full md:flex-col md:gap-3">
                    <ConnectionList
                      origin={form?.from?.name ?? search.data?.origin ?? null}
                      destination={form?.to?.name ?? search.data?.destination ?? null}
                      connections={connections}
                      departures={departuresMode ? nearbyDepartures : null}
                      departuresSingleStop={isStopPick}
                      selectedIndex={selected?.index ?? null}
                      onSelect={(connection, index) => {
                        setSelected({ connection, index });
                        setDetailSnap("half");
                      }}
                      onNewSearch={() => { setShowResult(false); setSelected(null); }}
                      onRefresh={() => form && runSearch(form)}
                      onPage={goPage}
                      paging={search.isPending}
                    />
                    {selected && !isMobile && (
                      // Höhe bleibt im Fenster: sonst wächst die Details-Spalte über
                      // den Viewport und der innere Scroller bekommt keine Grenze.
                      <div className="absolute left-[432px] top-0 max-h-[var(--sheet-max-desktop)]">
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
                </DragSheet>
              )}
              </div>

              {selected && isMobile && (
                // Feste Höhe statt max-h: die Rail (h-full) braucht einen
                // begrenzten Elternteil, sonst wächst sie über den Viewport.
                <DragSheet
                  snap={detailSnap}
                  onSnapChange={(snap) => setSheetInset(Math.round(sheetMaxMobile() * snapRatio(snap)))}
                  // Gleiche Regel wie bei der Liste: kleines Detail + offene
                  // Maske -> Tipp holt das Detail auf half und schließt die Maske.
                  // Gleiche Regel für die Details.
                  onInteract={() => {
                    if (!isMobile) return;
                    if (detailSnap === "peek") {
                      setSearchCompact(true);
                      setDetailSnap("half");
                    }
                  }}
                >
                  <DetailRail
                          connection={selected.connection}
                          onClose={() => setSelected(null)}
                          shareContext={
                            form
                              ? { from: form.from, to: form.to, date: form.date, time: form.time, arrival: form.arrival }
                              : undefined
                          }
                        />
                </DragSheet>
              )}

            </>
          )}

        </div>
      )}
    </AppShell>
  );
}
