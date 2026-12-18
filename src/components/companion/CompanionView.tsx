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
import { formatDuration } from "@/lib/duration";
import { minutesUntil } from "@/lib/timeLabel";
import { DeltaText } from "@/components/ui/PunctualityNote";
import { Icon } from "@/components/ui/Icon";
import { LineBadge } from "@/components/ui/LineBadge";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { motColor, motIcon, motKindForLeg } from "@/components/ui/mot";
import type { CompanionController, CompanionLive } from "@/hooks/useCompanion";

const PHASE_LABEL: Record<CompanionPhase, MessageKey> = {
  "before-boarding": "companion.phase.before-boarding",
  riding: "companion.phase.riding",
  "waiting-transfer": "companion.phase.waiting-transfer",
  done: "companion.phase.done",
  cancelled: "companion.phase.cancelled",
};

const ACTION_LABEL: Record<CompanionPhase, MessageKey> = {
  "before-boarding": "companion.nextBoard",
  riding: "companion.nextAlight",
  "waiting-transfer": "companion.nextTransfer",
  done: "companion.nextArrived",
  cancelled: "companion.nextCancelled",
};

type LegStatus = "done" | "active" | "next" | "planned" | "cancelled";

const STATUS_LABEL: Record<LegStatus, MessageKey> = {
  done: "companion.statusDone",
  active: "companion.statusActive",
  next: "companion.statusNext",
  planned: "companion.statusPlanned",
  cancelled: "companion.statusCancelled",
};

type RowStatus = "passed" | "current" | "next" | "destination" | "start" | "planned";

interface Row {
  id?: string;
  name: string;
  platform: string | null;
  planned: string | null;
  actual: string | null;
  delayMin: number | null;
  coords?: string;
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
    coords: stop.coords,
    status: "planned",
  };
}

/**
 * Halte einer Etappe: live, sobald der Verlauf der aktiven Etappe da ist,
 * sonst aus dem Plan. Die Statuswerte (gefahren/aktuell/naechster/Ziel)
 * kommen aus dem Zustand — dieselbe Quelle wie die Meldungen.
 */
function rowsFor(leg: CompanionLeg, state: CompanionState, live: CompanionLive | null): Row[] {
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
        coords: stop.coords,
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

function legStatus(leg: CompanionLeg, state: CompanionState): LegStatus {
  if (leg.index < state.legIndex || state.phase === "done") return "done";
  if (leg.index > state.legIndex) return "planned";
  if (state.phase === "cancelled") return "cancelled";
  return state.phase === "riding" ? "active" : "next";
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

/** Anteil der Fahrt, der hinter uns liegt — fuer den Balken in der Uebersicht. */
function journeyProgress(
  plan: NonNullable<CompanionController["plan"]>,
  state: CompanionState,
  live: CompanionLive | null,
): number {
  if (plan.legs.length === 0) return 0;
  if (state.phase === "done") return 1;
  const leg = plan.legs[state.legIndex];
  if (!leg) return 0;
  const rows = rowsFor(leg, state, live);
  const reached = rows.filter((row) => row.status === "passed" || row.status === "current").length;
  const fraction = rows.length > 0 ? reached / rows.length : 0;
  return Math.min(1, (state.legIndex + fraction) / plan.legs.length);
}

export function CompanionView({
  controller,
  onClose,
  onReplan,
  onShowMap,
}: {
  controller: CompanionController;
  onClose: () => void;
  onReplan?: () => void;
  /** Karte auf einen Halt schicken („Auf der Karte zeigen"). */
  onShowMap?: (coords: string | null) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { plan, state, lastEvent, live, error } = controller;
  const [selected, setSelected] = useState(state?.legIndex ?? 0);
  const [tipOpen, setTipOpen] = useState(false);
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

  // ------------------------------------------------------------- leerer Zustand
  if (!plan || !state) {
    return (
      <Sheet role="dialog" ariaLabel={t("companion.title")} onClose={onClose} className="h-full">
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
  const focusRow = boardingPhase ? (activeRows[0] ?? null) : nextRow;
  const target = focusRow?.actual ?? focusRow?.planned ?? null;
  const planned = focusRow?.planned ?? null;
  const remaining = minutesUntil(target);
  const text = lastEvent ? companionText(lastEvent, locale) : null;
  const phaseLabel = t(PHASE_LABEL[state.phase]);
  const hasForecast = Boolean(live?.run.stops.some((stop) => stop.delayMin != null));
  const finished = state.phase === "done" || state.phase === "cancelled";
  const showBoarded = state.phase === "before-boarding" || state.phase === "waiting-transfer";
  const showAlighted = state.phase === "riding";

  const kind = activeLeg ? motKindForLeg(activeLeg) : "bus";
  const platformKey: MessageKey = kind === "train" ? "detail.platform" : "detail.platformBus";
  const platform = live?.platform ?? focusRow?.platform ?? activeLeg?.from.platform ?? null;

  const first = plan.legs[0];
  const last = plan.legs[plan.legs.length - 1];
  const firstMin = clockMinutes(first?.from.planned);
  const lastMin = clockMinutes(last?.to.planned);
  const durationMinutes =
    firstMin != null && lastMin != null ? clockDelta(lastMin, firstMin) : null;
  const duration = durationMinutes != null ? formatDuration(durationMinutes) : null;
  const transfers = Math.max(0, plan.legs.length - 1);
  const progress = journeyProgress(plan, state, live);
  const stopsLeft =
    state.phase === "riding"
      ? activeRows.filter(
          (row) => row.status === "next" || row.status === "planned" || row.status === "destination",
        ).length
      : Math.max(0, activeRows.length - 1);

  const delay = focusRow?.delayMin ?? null;
  const statusPill =
    state.phase === "cancelled"
      ? { label: t("companion.phase.cancelled"), tone: "delay" as const }
      : state.phase === "done"
        ? { label: t("companion.phase.done"), tone: "brand" as const }
        : delay == null
          ? { label: t("companion.noRealtime"), tone: "muted" as const }
          : delay === 0
            ? { label: t("companion.onTime"), tone: "brand" as const }
            : {
                label: `${delay > 0 ? "+" : ""}${delay} Min`,
                tone: "delay" as const,
              };

  const tip = (() => {
    if (state.phase === "cancelled") return t("companion.tipCancelled");
    if (state.phase === "done") return t("companion.done");
    if (!hasForecast) return t("companion.tipNoRealtime");
    if (state.phase === "riding") {
      return t("companion.tipRiding", {
        stop: focusRow?.name ?? activeLeg?.to.name ?? "",
        to: activeLeg?.to.name ?? "",
      });
    }
    if (state.phase === "waiting-transfer") {
      return t("companion.tipTransfer", {
        stop: activeLeg?.from.name ?? "",
        line: activeLeg?.line ?? "",
        time: target ?? "–",
      });
    }
    return t("companion.tipBefore", {
      platform: platform ?? "–",
      line: activeLeg?.line ?? "",
      time: target ?? "–",
      min: remaining != null && remaining > 0 ? remaining : 0,
    });
  })();

  const mapCoords = focusRow?.coords ?? activeLeg?.from.coords ?? activeLeg?.to.coords ?? null;
  const mapStop = focusRow?.name ?? activeLeg?.from.name ?? plan.origin.name;

  return (
    <Sheet role="dialog" ariaLabel={t("companion.title")} onClose={onClose} className="h-full">
      <SheetHeader className="px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-base font-semibold leading-tight text-[var(--ink)]">
              {t("companion.title")}
            </p>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                !finished && hasForecast
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                  : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-muted)]",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  !finished && hasForecast
                    ? "bg-[var(--brand)] motion-safe:animate-pulse"
                    : "bg-[var(--ink-muted)]",
                )}
              />
              {finished
                ? phaseLabel
                : hasForecast
                  ? t("companion.live")
                  : t("companion.noRealtime")}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
            {phaseLabel} · {plan.origin.name} → {plan.destination.name}
          </p>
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

      <SheetBody className="space-y-3 px-4 pb-6 pt-3">
        {/* ------------------------------------------------------- Uebersicht */}
        <section className="rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 break-words text-sm font-semibold leading-tight text-[var(--ink)]">
              {plan.origin.name} <span className="text-[var(--brand)]">→</span>{" "}
              {plan.destination.name}
            </p>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                statusPill.tone === "brand"
                  ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                  : statusPill.tone === "delay"
                    ? "bg-[var(--delay-soft)] text-[var(--delay)]"
                    : "bg-[var(--canvas)] text-[var(--ink-muted)]",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-1.5 rounded-full",
                  statusPill.tone === "brand"
                    ? "bg-[var(--brand)]"
                    : statusPill.tone === "delay"
                      ? "bg-[var(--delay)]"
                      : "bg-[var(--ink-muted)]",
                )}
              />
              {statusPill.label}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex min-w-0 items-center gap-2 font-semibold tabular text-[var(--ink)]">
              <span>{first?.from.planned ?? "–"}</span>
              <span className="h-1 w-12 shrink-0 overflow-hidden rounded-full bg-[var(--line)]">
                <span
                  className="block h-full rounded-full bg-[var(--brand)]"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </span>
              <span>{last?.to.planned ?? "–"}</span>
            </div>
            <span className="shrink-0 text-[var(--ink-muted)]">
              {duration ?? ""}
              {transfers === 0
                ? ` · ${t("results.direct")}`
                : ` · ${t(transfers === 1 ? "results.interchangeOne" : "results.interchangeMany", { count: transfers })}`}
            </span>
          </div>
        </section>

        {/* ------------------------------------------------- Naechster Schritt */}
        {activeLeg ? (
          <section
            data-testid="companion-status"
            className="relative overflow-hidden rounded-[var(--radius-sheet)] border-2 border-[var(--brand)] bg-[var(--brand-soft)] p-4"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-[var(--brand)] opacity-10 blur-2xl"
            />
            <div className="relative">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)] bg-[var(--surface)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--brand-strong)]">
                  <span className="size-1.5 rounded-full bg-[var(--brand)] motion-safe:animate-pulse" />
                  {t("companion.nextAction")} · {t(ACTION_LABEL[state.phase])}
                </span>
                {platform ? (
                  <span className="shrink-0 text-[11px] font-semibold text-[var(--brand-strong)]">
                    {t(platformKey, { platform })}
                  </span>
                ) : null}
              </div>

              <div className="mt-3 flex items-center gap-2.5">
                <LineBadge
                  line={activeLeg.line}
                  product={activeLeg.product}
                  mot={activeLeg.mot}
                  icon
                />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-[var(--ink)]">
                    {t("detail.direction", { name: activeLeg.direction || "–" })}
                  </p>
                  <p className="truncate text-xs text-[var(--ink-muted)]">
                    {activeLeg.from.name} → {activeLeg.to.name}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-end justify-between gap-3 border-b border-[var(--line)] pb-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    {boardingPhase ? t("companion.departure") : t("companion.arrival")}
                  </p>
                  <p className="text-4xl font-extrabold leading-none tracking-tight tabular text-[var(--ink)]">
                    {target ?? "–"}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  {remaining != null ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand)] px-2.5 py-1 text-xs font-bold tabular text-[var(--on-line)]">
                      <Icon name="clock" size={12} />
                      {remaining <= 0 ? t("departures.now") : t("departures.inMinutes", { min: remaining })}
                    </span>
                  ) : null}
                  {planned && planned !== target ? (
                    <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                      {t("companion.plannedTime", { time: planned })}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 space-y-1.5 text-sm">
                <p className="flex items-start gap-2 text-[var(--ink)]">
                  <Icon name="map-pin" size={16} className="mt-0.5 shrink-0 text-[var(--brand)]" />
                  <span className="min-w-0">
                    <span className="font-semibold">{focusRow?.name ?? activeLeg.to.name}</span>
                    {platform ? (
                      <span className="text-[var(--ink-muted)]">
                        {", "}
                        {t(platformKey, { platform })}
                      </span>
                    ) : null}
                  </span>
                </p>
                {stopsLeft > 0 ? (
                  <p className="flex items-center gap-2 text-[var(--ink-muted)]">
                    <Icon name="route" size={16} className="shrink-0" />
                    {t("companion.stopsLeft", { count: stopsLeft })}
                  </p>
                ) : null}
                {text ? (
                  <p className="flex items-start gap-2 text-[var(--ink-muted)]">
                    <Icon name="info" size={16} className="mt-0.5 shrink-0" />
                    <span className="min-w-0">
                      <span className="font-semibold text-[var(--ink)]">{text.title}</span>
                      {text.body ? <> · {text.body}</> : null}
                    </span>
                  </p>
                ) : null}
              </div>

              {onShowMap && mapCoords ? (
                <button
                  type="button"
                  onClick={() => onShowMap(mapCoords)}
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-field)] bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--on-line)]"
                >
                  <Icon name="locate-fixed" size={17} />
                  {t("companion.showMap")}
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* ----------------------------------------------------------- Korrektur */}
        <div className="flex flex-wrap gap-2">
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

        {/* ------------------------------------------------------ Begleiter-Tipp */}
        <section className="rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--canvas)] p-3.5">
          <div className="flex items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-field)] bg-[var(--brand-soft)] text-[var(--brand)]">
              <Icon name="info" size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--brand-strong)]">
                  {t("companion.tip")}
                </span>
                <button
                  type="button"
                  onClick={() => setTipOpen((open) => !open)}
                  className="text-[11px] font-semibold text-[var(--brand-strong)]"
                  aria-expanded={tipOpen}
                >
                  {tipOpen ? t("companion.less") : t("companion.details")}
                </button>
              </div>
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--ink)]">{tip}</p>
              {error ? (
                <p className="mt-1 text-xs text-[var(--delay)]">{t("results.failed")}</p>
              ) : null}
              {tipOpen ? (
                <div className="mt-2 border-t border-[var(--line)] pt-2 text-xs leading-relaxed text-[var(--ink-muted)]">
                  <p>{t("companion.locationHint")}</p>
                  <p className="mt-1">{t("companion.pushHint")}</p>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- Live-Karte */}
        {onShowMap && mapCoords ? (
          <section className="rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="size-2 shrink-0 rounded-full bg-[var(--brand)] motion-safe:animate-pulse" />
                <p className="min-w-0 truncate text-sm font-semibold text-[var(--ink)]">
                  {t("companion.mapLive")} · {mapStop}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onShowMap(mapCoords)}
                className="shrink-0 text-xs font-semibold text-[var(--brand-strong)]"
              >
                {t("companion.openMap")}
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">{t("companion.mapHint")}</p>
          </section>
        ) : null}

        {/* ------------------------------------------------------- Etappenwahl */}
        <div className="sticky top-0 z-10 -mx-4 border-y border-[var(--line)] bg-[var(--surface)] px-4 py-2">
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

        {/* -------------------------------------------------------- Reiseverlauf */}
        <section className="rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink)]">{t("companion.timeline")}</h2>
            <span className="text-xs text-[var(--ink-muted)]">
              {t("companion.sections", { count: plan.legs.length })}
            </span>
          </div>

          <ol className="mt-3 space-y-1">
            {plan.legs.map((entry) => {
              const selectedLeg = selected === entry.index;
              const rows = rowsFor(entry, state, live);
              const kindOfLeg = motKindForLeg(entry);
              const color = motColor(kindOfLeg);
              const platformKeyOfLeg: MessageKey =
                kindOfLeg === "train" ? "detail.platform" : "detail.platformBus";
              const status = legStatus(entry, state);
              return (
                <li
                  key={entry.index}
                  ref={(node) => {
                    sectionRefs.current[entry.index] = node;
                  }}
                  className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-2"
                >
                  <div className="relative flex justify-center self-stretch">
                    <span
                      aria-hidden
                      className="absolute inset-y-0 w-[4px] rounded-full"
                      style={{ background: color }}
                    />
                  </div>
                  <div className="min-w-0 pb-1">
                    <button
                      type="button"
                      onClick={() => go(entry.index)}
                      aria-expanded={selectedLeg}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-[var(--radius-field)] px-2 py-2 text-left",
                        selectedLeg ? "bg-[var(--canvas)]" : "hover:bg-[var(--canvas)]",
                      )}
                    >
                      <span
                        className="grid size-8 shrink-0 place-items-center rounded-full border-2 bg-[var(--surface)]"
                        style={{ borderColor: color, color }}
                      >
                        <Icon name={motIcon(kindOfLeg)} size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <LineBadge
                            line={entry.line}
                            product={entry.product}
                            mot={entry.mot}
                            compact
                          />
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                              status === "active"
                                ? "bg-[var(--brand)] text-[var(--on-line)]"
                                : status === "next"
                                  ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                                  : status === "cancelled"
                                    ? "bg-[var(--delay-soft)] text-[var(--delay)]"
                                    : "bg-[var(--canvas)] text-[var(--ink-muted)]",
                            )}
                          >
                            {status === "done" ? <Icon name="circle-check" size={10} /> : null}
                            {t(STATUS_LABEL[status])}
                          </span>
                        </span>
                        <span className="mt-1 block truncate text-sm font-semibold text-[var(--ink)]">
                          {entry.from.name} → {entry.to.name}
                        </span>
                        <span className="block truncate text-xs text-[var(--ink-muted)]">
                          {entry.from.planned ?? "–"} – {entry.to.planned ?? "–"} ·{" "}
                          {t("detail.direction", { name: entry.direction || "–" })}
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
                                  {t(platformKeyOfLeg, { platform: row.platform })}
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
        </section>

        {/* ------------------------------------------------------------ Fusszeile */}
        <div className="flex flex-wrap gap-2">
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
      </SheetBody>
    </Sheet>
  );
}
