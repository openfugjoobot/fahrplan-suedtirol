"use client";

import { useEffect, useRef, useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { LineBadge } from "@/components/ui/DelayBadge";
import { Icon } from "@/components/ui/Icon";

import { cn } from "@/lib/cn";
import { isMobileViewport } from "@/hooks/useIsMobile";
import { formatDuration } from "@/lib/duration";
import { timeDisplay } from "@/lib/timeLabel";


/**
 * Etappen-Badges wie die Favoriten-Pills in der Suchmaske:
 * alle Etappen in einer Zeile (horizontal scrollbar), der `…`-Button klappt
 * sie umbrechend auf. Der Button erscheint nur, wenn die Kette wirklich über
 * den Rand läuft — bei zwei Etappen gäbe es nichts zu öffnen.
 */
function LegBadges({ legs }: { legs: Leg[] }) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const chainRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = chainRef.current;
    if (!element || expanded) return;
    const check = () => setOverflowing(element.scrollWidth > element.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [legs, expanded]);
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
        ref={chainRef}
        className="fav-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5 pr-1"
        data-testid="leg-chain"
      >
        {legs.map((leg, index) => (
          <span key={`${leg.line}-${index}`} data-testid="leg-badge" className="shrink-0">
            {badge(leg, `${leg.line}-${index}`)}
          </span>
        ))}
        {/*
          Kette ist jetzt vollständig (alle Etappen, horizontal scrollbar).
          Der Punkt-Knopf bleibt als letztes Glied: er klappt die Kette
          umbrechend auf, damit man ohne Wischen alles auf einen Blick sieht.
        */}
        {overflowing && (
          <button
            type="button"
            aria-label="alle Etappen untereinander anzeigen"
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
  onOpen,
}: {
  connection: Connection;
  index: number;
  selected: boolean;
  /**
   * Zeile antippen. Mobil: Details öffnen (ein Ziel pro Zeile). Desktop:
   * Verbindung auf der Karte zeigen, Details hängen am Pfeil rechts.
   */
  onSelect: (index: number) => void;
  /** Pfeil rechts (nur Desktop): Details öffnen. */
  onOpen: (index: number) => void;
}) {
  const first = connection.legs[0];
  const last = connection.legs[connection.legs.length - 1];
  const departure = first?.departure ?? null;
  const arrival = last?.arrival ?? null;
  const delayed = departure?.punctuality.kind === "known" && departure.punctuality.delayMin >= 2;
  const departureTime = timeDisplay(
    departure?.realtime ?? connection.depart ?? null,
    departure?.planned ?? connection.depart ?? null,
    departure?.punctuality ?? { kind: "unknown" },
  );
  const arrivalTime = timeDisplay(
    arrival?.realtime ?? connection.arrive ?? null,
    arrival?.planned ?? connection.arrive ?? null,
    arrival?.punctuality ?? { kind: "unknown" },
  );

  return (
    /*
      Zwei getrennte Klickziele: die Zeile wählt die Verbindung auf der Karte
      aus, der schmale Griff rechts öffnet die Details. Die Auswahl ist bewusst
      ein `<button>` und der Griff ein Geschwister — verschachtelte Buttons
      wären ungültiges HTML und für Tastatur/Screenreader nicht mehr trennbar.
    */
    <div
      className={cn(
        "flex w-full items-stretch rounded-[var(--radius-field)]",
        "transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)]",
        selected
          ? "bg-[var(--brand-soft)] shadow-[inset_3px_0_0_0_var(--brand)]"
          : "hover:bg-[var(--canvas)]",
      )}
    >
    <button
      type="button"
      data-testid="connection-row"
      onClick={() => {
        /*
          Mobil gibt es nur ein Klickziel: die Zeile führt in die Details.
          Der Pfeil als zweites, 32 px schmales Ziel war die häufigste
          Fehlbedienung — man wollte das Detail und landete auf der Karte.
        */
        if (isMobileViewport()) {
          onOpen(index);
          return;
        }
        onSelect(index);
      }}
      aria-pressed={selected}
      aria-haspopup={isMobileViewport() ? "dialog" : undefined}
      className={cn(
        /*
          Mobil: die Zeile nimmt die volle Breite (kein Pfeil mehr), damit sie
          selbst die Trefferfläche ist. Desktop: Platz für den Pfeil rechts.
        */
        "grid min-w-0 flex-1 grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 px-3 py-3 text-left",
        "rounded-[var(--radius-field)] active:bg-[var(--brand-soft)]/60",
        "md:rounded-l-[var(--radius-field)] md:rounded-r-none",
      )}
    >
      <span className="flex flex-col">
        {/*
          Eine Regel für alle Ansichten (siehe lib/timeLabel):
          Echtzeit da + pünktlich -> „pünktlich"; Echtzeit da + Verspätung ->
          Planzeit + +N; keine Echtzeit -> nur die Planzeit, keine zweite Zeile.
        */}
        <span className="text-[20px] font-bold leading-none text-[var(--ink)] tabular">
          {departureTime.main}
        </span>
        {departureTime.sub === "punctual" ? (
          <span className="mt-1 text-[12px] font-semibold leading-none text-[var(--ok)]">pünktlich</span>
        ) : departureTime.sub === "delay" ? (
          <span data-planned className="mt-1 flex items-baseline gap-1 text-[12px] leading-none text-[var(--ink-muted)] tabular">
            {departure?.planned ?? ""}
            <span className="font-bold" style={{ color: "var(--delay)" }}>
              {departureTime.delayMin > 0 ? `+${departureTime.delayMin}` : departureTime.delayMin}
            </span>
          </span>
        ) : null}
      </span>

      <span className="min-w-0">
        <LegBadges legs={connection.legs} />
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1">
            <Icon name="clock" size={13} />
            {formatDuration(connection.duration)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="repeat" size={13} />
            {connection.interchange === 0 ? "direkt" : `${connection.interchange}× umsteigen`}
          </span>
          {delayed ? (
            <span className="sr-only">
              Verspätung {departure?.punctuality.kind === "known" ? departure.punctuality.delayMin : 0} Minuten
            </span>
          ) : null}
        </span>
      </span>

      <span className="flex flex-col items-end">
        <span className="text-[20px] font-bold leading-none text-[var(--ink)] tabular">
          {arrivalTime.main}
        </span>
        {arrivalTime.sub === "punctual" ? (
          <span className="mt-1 text-[12px] font-semibold leading-none text-[var(--ok)]">pünktlich</span>
        ) : arrivalTime.sub === "delay" ? (
          <span className="mt-1 flex items-baseline justify-end gap-1 text-[12px] leading-none text-[var(--ink-muted)] tabular">
            {arrival?.planned ?? ""}
            <span className="font-bold" style={{ color: "var(--delay)" }}>
              {arrivalTime.delayMin > 0 ? `+${arrivalTime.delayMin}` : arrivalTime.delayMin}
            </span>
          </span>
        ) : null}
      </span>
    </button>

    {/*
      Mobil: die gewählte Zeile zeigt rechts eine 44 px breite Aktion. Ohne
      Auswahl bleibt die Zeile sauber — ein Tipp führt ja schon in die Details.
    */}
    {selected && (
      <button
        type="button"
        data-testid="connection-share"
        onClick={() => onOpen(index)}
        aria-label="Details öffnen"
        title="Details"
        className="grid w-11 shrink-0 place-items-center border-l border-[var(--brand)]/25 text-[var(--brand-strong)] hover:bg-[var(--brand)]/10 md:hidden"
      >
        <Icon name="chevron-right" size={18} />
      </button>
    )}

    {/* Griff für die Details: schmal, aber 44 px breit als Klickziel. */}
    <button
      type="button"
      data-testid="connection-open"
      onClick={() => onOpen(index)}
      aria-label={`Details zu ${connection.depart ?? "–"}–${connection.arrive ?? "–"} öffnen`}
      title="Details"
      className={cn(
        "grid w-8 shrink-0 place-items-center rounded-r-[var(--radius-field)] border-l max-md:hidden",
        "transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)]",
        selected
          ? "border-[var(--brand)]/25 text-[var(--brand-strong)] hover:bg-[var(--brand)]/10"
          : "border-[var(--line)] text-[var(--ink-muted)] hover:bg-[var(--canvas)]",
      )}
    >
      <Icon name="chevron-right" size={18} />
    </button>
    </div>
  );
}
