"use client";

import { useEffect, useRef, useState } from "react";
import type {
  CompanionLeg,
  CompanionPhase,
  CompanionStopRef,
  CompanionState,
} from "@/domain/companion";
import { clockDelta, clockMinutes, stopIndexOf } from "@/domain/companion";
import type { TripStop } from "@/domain/connection";
import type { MessageKey } from "@/i18n/messages";
import { useLocale, useT } from "@/i18n/provider";
import { companionText } from "@/lib/companionText";
import { cn } from "@/lib/cn";
import { localNow } from "@/lib/zone";
import { DeltaText } from "@/components/ui/PunctualityNote";
import { Icon } from "@/components/ui/Icon";
import { LineBadge } from "@/components/ui/LineBadge";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { motColor, motKindForLeg } from "@/components/ui/mot";
import type { CompanionController, CompanionLive } from "@/hooks/useCompanion";

const PHASE_LABEL: Record<CompanionPhase, MessageKey> = {
  "before-boarding": "companion.phase.before-boarding",
  riding: "companion.phase.riding",
  "waiting-transfer": "companion.phase.waiting-transfer",
  done: "companion.phase.done",
  cancelled: "companion.phase.cancelled",
};

type RowStatus = "passed" | "current" | "next" | "destination" | "start" | "planned";

interface Row {
  id?: string;
  name: string;
  platform: string | null;
  planned: string | null;
  actual: string | null;
  delayMin: number | null;
  status: RowStatus;
}

function addMinutes(clock: string | null, minutes: number | null): string | null {
  if (!clock || minutes == null) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (!match) return null;
  const total = (Number(match[1]) * 60 + Number(match[2]) + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function planStop(stop: CompanionStopRef): Row {
  return {
    id: stop.id,
    name: stop.name,
    platform: stop.platform ?? null,
    planned: stop.planned ?? null,
    actual: null,
    delayMin: null,
    status: "planned",
  };
}

/**
 * Halte einer Etappe: live, sobald der Verlauf der aktiven Etappe da ist,
 * sonst aus dem Plan. Die Statuswerte (gefahren/aktuell/naechster/Ziel)
 * kommen aus dem Zustand — dieselbe Quelle wie die Meldungen.
 */
function rowsFor(
  leg: CompanionLeg,
  state: CompanionState,
  live: CompanionLive | null,
): Row[] {
  const isActive = leg.index === state.legIndex;
  let rows: Row[] = [];
  let offset = 0;

  if (isActive && live && live.legIndex === leg.index && live.run.stops.length > 0) {
    const from = stopIndexOf(live.run.stops, leg.from);
    const to = stopIndexOf(live.run.stops, leg.to, Math.max(0, from));
    if (from >= 0) {
      const slice = live.run.stops.slice(from, to >= 0 ? to + 1 : undefined);
      offset = from;
      rows = slice.map((stop: TripStop) => ({
        id: stop.id,
        name: stop.name,
        platform: stop.platform ?? null,
        planned: stop.time,
        actual: addMinutes(stop.time, stop.delayMin),
        delayMin: stop.delayMin,
        status: "planned",
      }));
    }
  }

  if (rows.length === 0) {
    const stops = leg.stops?.length ? leg.stops : [leg.from, leg.to];
    rows = stops.map(planStop);
  }

  const last = rows.length - 1;
  return rows.map((row, index) => {
    let status: RowStatus;
    if (isActive && state.phase === "riding") {
      const current = Math.max(0, Math.min(last, state.progressIndex - offset));
      if (current >= last) {
        status = index === last ? "destination" : "passed";
      } else if (index < current) {
        status = "passed";
      } else if (index === current) {
        status = "current";
      } else if (index === current + 1) {
        status = "next";
      } else {
        status = index === last ? "destination" : "planned";
      }
    } else if (leg.index < state.legIndex || state.phase === "done") {
      status = index === last ? "destination" : "passed";
    } else {
      status = index === 0 ? "start" : index === last ? "destination" : "planned";
    }
    return { ...row, status };
  });
}

function Node({ status }: { status: RowStatus }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute -left-[21px] top-2 size-2.5 rounded-full border-2",
        status === "passed"
          ? "border-[var(--ink-muted)] bg-[var(--surface)]"
          : status === "current"
            ? "border-[var(--brand)] bg-[var(--surface)] ring-2 ring-[var(--brand-soft)]"
            : status === "next"
              ? "border-[var(--brand)] bg-[var(--brand)]"
              : status === "destination"
                ? "border-[var(--brand)] bg-[var(--brand)] ring-2 ring-[var(--brand-soft)]"
                : "border-[var(--ink-muted)] bg-[var(--surface)]",
      )}
    />
  );
}

export function CompanionView({
  controller,
  onClose,
  onReplan,
}: {
  controller: CompanionController;
  onClose: () => void;
  onReplan?: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { plan, state, lastEvent, live, error } = controller;
  const [selected, setSelected] = useState(state?.legIndex ?? 0);
  const sectionRefs = useRef<Record<number, HTMLLIElement | null>>({});

  const activeLegIndex = state?.legIndex ?? null;
  useEffect(() => {
    if (activeLegIndex != null) setSelected(activeLegIndex);
  }, [activeLegIndex]);

  const go = (index: number) => {
    if (!plan) return;
    const next = Math.max(0, Math.min(plan.legs.length - 1, index));
    setSelected(next);
    const scroll = () =>
      sectionRefs.current[next]?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(scroll);
    else scroll();
  };

  if (!plan || !state) {
    return (
      <Sheet
        role="dialog"
        ariaLabel={t("companion.title")}
        onClose={onClose}
        className="h-full"
      >
        <SheetHeader className="px-4 py-3">
          <div className="min-w-0">
            <p className="text-base font-semibold text-[var(--ink)]">{t("companion.title")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("companion.close")}
            className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </SheetHeader>
        <SheetBody className="px-4 py-6">
          <p className="text-base font-semibold text-[var(--ink)]">{t("companion.emptyTitle")}</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
            {t("companion.emptyHint")}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 inline-flex min-h-10 items-center rounded-[var(--radius-pill)] bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--on-line)]"
          >
            {t("companion.emptyAction")}
          </button>
        </SheetBody>
      </Sheet>
    );
  }

  const activeLeg = plan.legs[state.legIndex] ?? null;
  const activeRows = activeLeg ? rowsFor(activeLeg, state, live) : [];
  const boardingPhase = state.phase === "before-boarding" || state.phase === "waiting-transfer";
  const nextRow =
    activeRows.find((row) => row.status === "next") ??
    activeRows.find((row) => row.status === "destination") ??
    activeRows[0] ??
    null;
  /* Vor dem Einstieg zaehlt der Einstiegshalt samt Abfahrt, nicht das Ziel. */
  const focusRow = boardingPhase ? (activeRows[0] ?? null) : nextRow;
  const nowMin = clockMinutes(localNow().time);
  const target = focusRow?.actual ?? focusRow?.planned ?? null;
  const remaining =
    nowMin != null && target != null
      ? clockDelta(clockMinutes(target) ?? nowMin, nowMin)
      : null;
  const text = lastEvent ? companionText(lastEvent, locale) : null;
  const phaseLabel = t(PHASE_LABEL[state.phase]);
  const isLive = Boolean(live && activeLeg && live.legIndex === activeLeg.index);
  const hasForecast = Boolean(
    live?.run.stops.some((stop) => stop.delayMin != null),
  );
  const showBoarded = state.phase === "before-boarding" || state.phase === "waiting-transfer";
  const showAlighted = state.phase === "riding";

  return (
    <Sheet
      role="dialog"
      ariaLabel={t("companion.title")}
      onClose={onClose}
      className="h-full"
    >
      <SheetHeader className="px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            {t("companion.title")}
          </p>
          <p className="truncate text-base font-semibold leading-tight text-[var(--ink)]">
            {plan.origin.name} → {plan.destination.name}
          </p>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{phaseLabel}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("companion.close")}
          className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
        >
          <Icon name="x" size={18} />
        </button>
      </SheetHeader>

      <SheetBody className="px-4 pb-6 pt-3">
        {/* ---------------------------------------------------- aktueller Stand */}
        {activeLeg ? (
          <section
            data-testid="companion-status"
            className="rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--canvas)] p-3"
          >
            <div className="flex items-center gap-2">
              <LineBadge
                line={activeLeg.line}
                product={activeLeg.product}
                mot={activeLeg.mot}
                icon
              />
              <span className="min-w-0 truncate text-sm font-semibold text-[var(--ink)]">
                {t("detail.direction", { name: activeLeg.direction || "–" })}
              </span>
              <span
                className={cn(
                  "ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                  isLive
                    ? "bg-[var(--brand)] text-[var(--on-line)]"
                    : "bg-[var(--surface)] text-[var(--ink-muted)]",
                )}
              >
                {hasForecast ? t("companion.live") : t("companion.noRealtime")}
              </span>
            </div>

            <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
              {text?.title ?? phaseLabel}
            </p>
            <p className="text-sm leading-snug text-[var(--ink-muted)]">
              {text?.body ??
                t("companion.leg", {
                  line: activeLeg.line,
                  from: activeLeg.from.name,
                  to: activeLeg.to.name,
                })}
            </p>

            {error ? (
              <p className="mt-2 text-xs text-[var(--delay)]">{t("results.failed")}</p>
            ) : null}

            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              <div className="min-w-0">
                <dt className="text-xs text-[var(--ink-muted)]">
                  {boardingPhase ? t("companion.boardStop") : t("companion.nextStop")}
                </dt>
                <dd className="truncate font-semibold text-[var(--ink)]">
                  {focusRow?.name ?? activeLeg.to.name}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[var(--ink-muted)]">
                  {boardingPhase
                    ? t("companion.departure")
                    : focusRow?.actual
                      ? t("companion.arrival")
                      : t("companion.planned")}
                </dt>
                <dd className="flex items-baseline gap-1.5 font-semibold tabular text-[var(--ink)]">
                  {focusRow?.actual ?? focusRow?.planned ?? "–"}
                  {focusRow?.delayMin != null && focusRow.delayMin !== 0 ? (
                    <DeltaText minutes={focusRow.delayMin} />
                  ) : null}
                  {remaining != null && remaining >= 0 && remaining <= 120 ? (
                    <span className="text-xs font-normal text-[var(--ink-muted)]">
                      {t("departures.inMinutes", { min: remaining })}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[var(--ink-muted)]">{t("companion.platform")}</dt>
                <dd className="truncate text-[var(--ink)]">
                  {live?.platform ?? focusRow?.platform ?? activeLeg.from.platform ?? "–"}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[var(--ink-muted)]">{t("companion.stopsLeft")}</dt>
                <dd className="text-[var(--ink)]">
                  {activeRows.filter((row) => row.status === "next" || row.status === "planned")
                    .length + (nextRow?.status === "destination" ? 1 : 0)}
                </dd>
              </div>
            </dl>
          </section>
        ) : null}

        {/* ------------------------------------------------------- Etappenwahl */}
        <div className="sticky top-0 z-10 -mx-4 mt-3 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => go(selected - 1)}
              disabled={selected <= 0}
              aria-label={t("companion.prevLeg")}
              className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] disabled:opacity-40 hover:bg-[var(--canvas)]"
            >
              <Icon name="arrow-left" size={16} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                {t("companion.legOf", { index: selected + 1, count: plan.legs.length })}
              </p>
              <div className="mt-1 flex gap-1 overflow-x-auto pb-0.5">
                {plan.legs.map((entry) => (
                  <button
                    key={entry.index}
                    type="button"
                    aria-pressed={selected === entry.index}
                    onClick={() => go(entry.index)}
                    className={cn(
                      "flex shrink-0 items-center gap-1 rounded-full px-2 py-1",
                      selected === entry.index
                        ? "bg-[var(--brand-soft)] font-semibold text-[var(--ink)]"
                        : "text-[var(--ink-muted)]",
                    )}
                  >
                    <LineBadge line={entry.line} product={entry.product} mot={entry.mot} compact />
                    <span className="sr-only">
                      {t("companion.legOf", { index: entry.index + 1, count: plan.legs.length })}
                    </span>
                    {entry.index === state.legIndex ? (
                      <span aria-hidden className="size-1.5 rounded-full bg-[var(--brand)]" />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => go(selected + 1)}
              disabled={selected >= plan.legs.length - 1}
              aria-label={t("companion.nextLeg")}
              className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] disabled:opacity-40 hover:bg-[var(--canvas)]"
            >
              <Icon name="arrow-right" size={16} />
            </button>
          </div>
        </div>

        {/* ---------------------------------------------------- gesamter Verlauf */}
        <ol className="mt-2 space-y-1">
          {plan.legs.map((entry) => {
            const selectedLeg = selected === entry.index;
            const active = state.legIndex === entry.index;
            const rows = rowsFor(entry, state, live);
            const kind = motKindForLeg(entry);
            const color = motColor(kind);
            const platformKey = kind === "train" ? "detail.platform" : "detail.platformBus";
            return (
              <li
                key={entry.index}
                ref={(node) => { sectionRefs.current[entry.index] = node; }}
                className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-2"
              >
                <div className="relative flex justify-center self-stretch">
                  <span
                    aria-hidden
                    className="absolute inset-y-0 w-[4px] rounded-full"
                    style={{ background: color }}
                  />
                </div>
                <div className="min-w-0 py-0.5">
                    <button
                      type="button"
                      onClick={() => go(entry.index)}
                      aria-expanded={selectedLeg}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-[var(--radius-field)] px-2 py-2 text-left",
                        selectedLeg ? "bg-[var(--canvas)]" : "hover:bg-[var(--canvas)]",
                      )}
                    >
                      <LineBadge
                        line={entry.line}
                        product={entry.product}
                        mot={entry.mot}
                        compact
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--ink)]">
                          {entry.from.name} → {entry.to.name}
                        </span>
                        <span className="block text-xs text-[var(--ink-muted)]">
                          {entry.from.planned ?? "–"} – {entry.to.planned ?? "–"}
                          {active ? (
                            <span className="ml-1.5 font-semibold text-[var(--brand-strong)]">
                              {state.phase === "riding"
                                ? t("companion.legNow")
                                : t("companion.legNext")}
                            </span>
                          ) : null}
                        </span>
                      </span>
                      <Icon
                        name={selectedLeg ? "chevron-up" : "chevron-down"}
                        size={16}
                        className="shrink-0 text-[var(--ink-muted)]"
                      />
                    </button>

                    {selectedLeg ? (
                      <ol className="mt-1">
                        {rows.map((row, index) => (
                          <li
                            key={`${row.name}-${index}`}
                            data-testid={`companion-stop-${row.status}`}
                            className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-2"
                          >
                            <Node status={row.status} />
                            <div className="min-w-0 py-1">
                              <p
                                className={cn(
                                  "break-words text-sm",
                                  row.status === "passed"
                                    ? "text-[var(--ink-muted)]"
                                    : "font-medium text-[var(--ink)]",
                                  (row.status === "current" || row.status === "next") &&
                                    "font-semibold",
                                )}
                              >
                                {row.name}
                                {row.status === "current" ? (
                                  <span className="ml-1.5 rounded-full bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--brand-strong)]">
                                    {t("companion.legNow")}
                                  </span>
                                ) : null}
                              </p>
                              {row.platform ? (
                                <p className="text-xs text-[var(--ink-muted)]">
                                  {t(platformKey, { platform: row.platform })}
                                </p>
                              ) : null}
                            </div>
                            <div className="whitespace-nowrap py-1 text-right text-sm tabular">
                              <span className="text-[var(--ink)]">
                                {row.actual ?? row.planned ?? "–"}
                              </span>
                              {row.delayMin != null && row.delayMin !== 0 ? (
                                <span className="ml-1">
                                  <DeltaText
                                    minutes={row.delayMin}
                                    muted={row.status === "passed"}
                                  />
                                </span>
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : null}
                </div>
              </li>
            );
          })}
        </ol>

        {/* ---------------------------------------------------------- Korrektur */}
        <div className="mt-4 flex flex-wrap gap-2">
          {showBoarded ? (
            <button
              type="button"
              onClick={() => controller.correct("boarded")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--brand)] px-3.5 text-sm font-semibold text-[var(--on-line)]"
            >
              <Icon name="circle-check" size={16} />
              {t("companion.boarded")}
            </button>
          ) : null}
          {showAlighted ? (
            <button
              type="button"
              onClick={() => controller.correct("alighted")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--brand)] px-3.5 text-sm font-semibold text-[var(--on-line)]"
            >
              <Icon name="circle-check" size={16} />
              {t("companion.alighted")}
            </button>
          ) : null}
          {showBoarded ? (
            <button
              type="button"
              onClick={() => controller.correct("not-boarded")}
              className="inline-flex min-h-10 items-center rounded-[var(--radius-pill)] border border-[var(--line)] px-3.5 text-sm font-medium text-[var(--ink)]"
            >
              {t("companion.notBoarded")}
            </button>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {onReplan ? (
            <button
              type="button"
              onClick={onReplan}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--line)] px-3.5 text-sm font-medium text-[var(--ink)]"
            >
              <Icon name="rotate-ccw" size={16} />
              {t("companion.replan")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              controller.stop();
              onClose();
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--line)] px-3.5 text-sm font-medium text-[var(--ink-muted)]"
          >
            <Icon name="x" size={16} />
            {t("companion.stop")}
          </button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[var(--ink-muted)]">
          {t("companion.locationHint")}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
          {t("companion.pushHint")}
        </p>
      </SheetBody>
    </Sheet>
  );
}
