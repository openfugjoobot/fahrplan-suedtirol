"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { LineBadge } from "@/components/ui/DelayBadge";
import { Icon } from "@/components/ui/Icon";
import { ShareButton } from "./ShareButton";

import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/duration";
import { timeDisplay } from "@/lib/timeLabel";


/**
 * Etappen-Badges: alle Etappen in einer Zeile, horizontal scrollbar.
 *
 * Früher gab es zusätzlich einen `…`-Knopf, der die Kette umbrechend aufklappte.
 * Der ist entfallen: er war mitten in der Zeile ein drittes Klickziel, und in
 * einer scrollbaren Leiste wusste man nie, ob der Knopf „mehr” oder „anders”
 * bedeutet. Es bleibt beim Wischen.
 */
function LegBadges({ legs }: { legs: Leg[] }) {
  const chainRef = useRef<HTMLSpanElement>(null);
  /**
   * Wisch-Hinweis nur, wenn es wirklich etwas zu wischen gibt. Der Fade am
   * rechten Rand verschwindet, sobald man am Ende angekommen ist — sonst
   * behauptet er weiter „hier geht es weiter".
   */
  const [more, setMore] = useState({ right: false, left: false });

  const measure = useCallback(() => {
    const el = chainRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setMore({
      right: max > 1 && el.scrollLeft < max - 1,
      left: el.scrollLeft > 1,
    });
  }, []);

  useEffect(() => {
    measure();
    const el = chainRef.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [measure, legs]);

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        ref={chainRef}
        data-testid="leg-chain"
        data-more-right={more.right ? "true" : undefined}
        data-more-left={more.left ? "true" : undefined}
        className={cn(
          "fav-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5 pr-2",
          /*
            Fade statt harter Kante: rechts ein weicher Verlauf in der
            Zeilenfarbe, links erst nach dem ersten Wischen. Beides über
            Masken, damit der Verlauf auf jedem Hintergrund passt (weiß bei
            Hover, brand-soft bei Auswahl).
          */
          more.right && more.left
            ? "[mask-image:linear-gradient(to_right,transparent,black_22px,black_calc(100%-34px),transparent)]"
            : more.right
              ? "[mask-image:linear-gradient(to_right,black_calc(100%-34px),transparent)]"
              : more.left
                ? "[mask-image:linear-gradient(to_right,transparent,black_22px)]"
                : undefined,
        )}
      >
        {legs.map((leg, index) => (
          <span key={`${leg.line}-${index}`} data-testid="leg-badge" className="shrink-0">
            <LineBadge
              line={leg.line}
              product={leg.product}
              symbol={leg.symbol}
              code={leg.code}
              mot={leg.mot}
              modeType={leg.modeType}
              durationMin={leg.durationMin}
              icon
            />
          </span>
        ))}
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
  /**
   * Zeile antippen: Verbindung auf die Karte legen UND Details öffnen.
   * Ein Ziel pro Zeile — der schmale Pfeil als zweites Ziel war die häufigste
   * Fehlbedienung.
   */
  onSelect: (index: number) => void;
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
      onClick={() => onSelect(index)}
      aria-pressed={selected}
      aria-haspopup="dialog"
      className={cn(
        /*
          Die Zeile ist auf beiden Größen die volle Trefferfläche: kein
          abgetrennter Pfeil mehr, der 32 px schmal war.
        */
        "grid min-w-0 flex-1 grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 rounded-[var(--radius-field)] px-3 py-3 text-left",
        "active:bg-[var(--brand-soft)]/60",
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
      Die gewählte Zeile: ganz rechts ein Share-Button für diese Verbindung,
      daneben der Weiter-Pfeil (Details).
    */}
    {selected && (
      <>
        <ShareButton
          connection={connection}
          context={{
            from: { id: "", name: "–", place: "", coords: "", kind: "stop" },
            to: { id: "", name: "–", place: "", coords: "", kind: "stop" },
            date: "",
            time: "",
            arrival: false
          }}
          label="Verbindung teilen"
        />
        <button
          type="button"
          data-testid="connection-share"
          onClick={() => onSelect(index)}
          aria-label="Details öffnen"
          title="Details"
          className="grid w-11 shrink-0 place-items-center border-l border-[var(--brand)]/25 text-[var(--brand-strong)] hover:bg-[var(--brand)]/10"
        >
          <Icon name="chevron-right" size={18} />
        </button>
      </>
    )}

    </div>
  );
}
