"use client";

import type { Departure } from "@/domain/departure";
import type { TripStop } from "@/domain/connection";
import { LineBadge } from "@/components/ui/LineBadge";
import { Icon } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { DeltaText } from "@/components/ui/PunctualityNote";
import { NoticeList } from "@/components/departures/NoticeRow";
import { AXIS_CLASS, AXIS_STYLE } from "@/components/detail/DetailRail";
import { timeDisplay } from "@/lib/timeLabel";
import { cn } from "@/lib/cn";

/**
 * Fahrzeugverlauf einer Abfahrt: die Halte davor und danach mit Planzeit und
 * Verspätung — dieselbe Ansicht, die man aus den Verbindungsdetails kennt.
 *
 * Die Daten liefert EFA am Ende jedes Abfahrtseintrags (`prevStopSeq` und
 * `onwardStopSeq`), aber nur wenn die Abfrage `includeCompleteStopSeq=1` setzt.
 * Ohne diese Angaben zeigt die Ansicht einen Hinweis statt einer leeren Liste.
 */
function StopRow({
  stop,
  state,
  index,
}: {
  stop: TripStop;
  /** "passed" = schon gefahren, "current" = die gefragte Haltestelle, "next". */
  state: "passed" | "current" | "next";
  index: number;
}) {
  const dimmed = state === "passed";
  return (
    <li
      data-testid={`trip-stop-${state}`}
      className="grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3"
    >
      <div className="relative flex justify-center self-stretch">
        <span
          aria-hidden
          className={AXIS_CLASS}
          style={{ ...AXIS_STYLE, background: dimmed ? "var(--line)" : "var(--brand)" }}
        />
        <span
          className={cn(
            "fp-node-in relative z-10 size-4 shrink-0 rounded-full",
            state === "current"
              ? "border-0 bg-[var(--brand)] ring-[3px] ring-[var(--surface)]"
              : dimmed
                ? "border-2 border-[var(--line)] bg-[var(--surface)] ring-2 ring-[var(--surface)]"
                : "size-4 border-[3px] border-[var(--brand)] bg-[var(--surface)] ring-2 ring-[var(--surface)]",
          )}
          style={{ zIndex: 1, "--i": index } as React.CSSProperties}
        />
      </div>
      <div className="min-w-0 pb-1">
        <p
          className={cn(
            "break-words text-[15px]",
            state === "current" ? "font-bold text-[var(--ink)]" : dimmed ? "text-[var(--ink-muted)]" : "font-semibold text-[var(--ink)]",
          )}
        >
          {stop.name}
        </p>
        {state === "current" ? (
          <p className="mt-0.5 text-[12px] text-[var(--brand-strong)]">hier fährt er gerade ab</p>
        ) : null}
      </div>
      <div className="whitespace-nowrap py-0.5 text-right text-[13px] tabular text-[var(--ink-muted)]">
        {stop.time ?? ""}
        {stop.delayMin != null && stop.delayMin !== 0 ? (
          <span className="ml-1">
            <DeltaText minutes={stop.delayMin} />
          </span>
        ) : null}
      </div>
    </li>
  );
}

export function TripRail({
  departure,
  onClose,
  backLabel,
}: {
  departure: Departure;
  onClose: () => void;
  /** Mobil: Zurück-Pfeil statt X (die Liste kam von hier). */
  backLabel?: string;
}) {
  const prev = departure.prevStops ?? [];
  const next = departure.nextStops ?? [];
  const hatVerlauf = prev.length > 0 || next.length > 0;
  const time = timeDisplay(departure.realtime, departure.planned, departure.punctuality);
  const countdown =
    departure.punctuality.kind === "known" && typeof departure.countdownMin === "number"
      ? departure.countdownMin <= 0
        ? "jetzt"
        : `in ${departure.countdownMin} min`
      : null;

  return (
    <Sheet
      role="dialog"
      ariaLabel="Fahrtverlauf"
      className="pointer-events-auto relative rounded-none md:rounded-[var(--radius-sheet)]"
    >
      <SheetHeader className="px-4 pt-1.5 pb-2.5" data-sheet-head>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-[15px] font-semibold leading-tight text-[var(--ink)]">
            <LineBadge line={departure.line} product={departure.product} mot={departure.mot} icon compact />
            <span className="truncate">{departure.destination}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[12px] leading-tight text-[var(--ink-muted)]">
            <Icon name="clock" size={12} />
            {time.main}
            {countdown ? <span className="font-semibold text-[var(--brand-strong)]">{countdown}</span> : null}
            {departure.platform ? <span>· Steig {departure.platform}</span> : null}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={backLabel ? backLabel : "Fahrtverlauf schließen"}
          className={cn(
            "grid h-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]",
            backLabel ? "mr-1 w-auto gap-1 px-2.5 pr-3" : "size-9",
          )}
        >
          {backLabel ? (
            <span className="inline-flex items-center gap-1 text-[13px] font-medium">
              <Icon name="arrow-left" size={17} />
              {backLabel}
            </span>
          ) : (
            <Icon name="x" size={18} />
          )}
        </button>
      </SheetHeader>

      <SheetBody className="px-4 pb-6 pt-3">
        {departure.notices?.length ? (
          <div className="-mx-4 -mt-3 mb-3 border-b border-[var(--line)] bg-[var(--canvas)] px-4">
            <NoticeList notices={departure.notices} />
          </div>
        ) : null}

        {hatVerlauf ? (
          <ol>
            {prev.map((stop, index) => (
              <StopRow key={`prev-${stop.name}-${index}`} stop={stop} state="passed" index={index} />
            ))}
            <StopRow
              key="current"
              stop={{
                name: departure.stopName ?? departure.destination,
                time: time.main,
                delayMin: departure.punctuality.kind === "known" ? departure.punctuality.delayMin : null,
              }}
              state="current"
              index={prev.length}
            />
            {next.map((stop, index) => (
              <StopRow key={`next-${stop.name}-${index}`} stop={stop} state="next" index={prev.length + 1 + index} />
            ))}
          </ol>
        ) : (
          <p className="py-6 text-[13px] text-[var(--ink-muted)]">
            Für diese Fahrt liegt kein Verlauf vor.
          </p>
        )}
      </SheetBody>
    </Sheet>
  );
}
