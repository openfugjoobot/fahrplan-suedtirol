"use client";

import { useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { PunctualityLabel } from "@/components/ui/StatusDot";
import { LineBadge } from "@/components/ui/LineBadge";
import { Icon } from "@/components/ui/Icon";
import { buildTimeline } from "./buildTimeline";
import { ShareButton, type ShareContext } from "@/components/results/ShareButton";

function durationMin(connection: Connection): string {
  return connection.duration.replace(/^00:/, "").replace(/^0/, "");
}

function PlatformNote({ platform }: { platform: string | null }) {
  if (!platform) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-muted)]">
      <Icon name="corner-down-right" size={12} />
      Gleis {platform}
    </span>
  );
}

/** Ein Halt im Diagramm: Knoten + Name + Zeit. */
function StopNode({
  name,
  platform,
  clock,
  planned,
  punctuality,
  role,
}: {
  name: string;
  platform: string | null;
  clock: string | null;
  planned: string | null;
  punctuality: Parameters<typeof PunctualityLabel>[0]["punctuality"];
  role: "start" | "interchange" | "end";
}) {
  const delayed = punctuality.kind === "known" && punctuality.delayMin >= 2;
  const nodeClass =
    role === "end"
      ? "border-[var(--brand)] bg-[var(--brand)]"
      : role === "start"
        ? "border-[var(--ink)] bg-[var(--ink)]"
        : "border-[var(--ink-muted)] bg-[var(--surface)]";

  return (
    <div className="relative grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3">
      {/* Knoten sitzt auf der Achse; die Linie läuft vor und hinter ihm weiter,
          damit keine Lücke zwischen den Schritten entsteht. */}
      <div className="relative flex justify-center self-stretch">
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 bottom-0 mx-auto w-[3px] bg-[var(--ink)]"
          style={{ left: "50%", transform: "translateX(-50%)" }}
        />
        <span
          className={`relative mt-1.5 size-3 shrink-0 rounded-full border-2 ${nodeClass}`}
          style={{ zIndex: 1 }}
        />
      </div>
      <div className="min-w-0 pb-1">
        <p className="break-words text-[15px] font-semibold text-[var(--ink)]">{name}</p>
        <div className="flex flex-wrap items-center gap-x-2">
          <PlatformNote platform={platform} />
          {punctuality.kind === "known" ? (
            <span className="text-[12px]">
              <PunctualityLabel punctuality={punctuality} />
            </span>
          ) : null}
        </div>
      </div>
      <div className="whitespace-nowrap text-right">
        <p className="text-[15px] font-bold tabular text-[var(--ink)]">{clock ?? "–"}</p>
        {delayed && planned ? <p className="text-[12px] tabular text-[var(--ink-muted)]">{planned}</p> : null}
      </div>
    </div>
  );
}

/**
 * Fahrtabschnitt: Linie mit den Zwischenhalten dazwischen, damit der Verlauf
 * zwischen Start und Ziel in einer durchgehenden Bahn lesbar ist.
 */
function RideSegment({
  leg,
  walking,
  showStops,
  onToggleStops,
}: {
  leg: Leg;
  walking: boolean;
  showStops: boolean;
  onToggleStops: () => void;
}) {
  const lineColor = walking ? "var(--ink-muted)" : "var(--ink)";
  const lineBackground = walking
    ? `repeating-linear-gradient(to bottom, ${lineColor} 0 4px, transparent 4px 8px)`
    : lineColor;

  return (
    <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
      <div className="relative flex justify-center">
        <span
          aria-hidden
          className="absolute inset-y-0 w-[3px]"
          style={{ background: lineBackground, left: "50%", transform: "translateX(-50%)" }}
        />
      </div>

      <div className="mb-1">
        <div className="rounded-[var(--radius-field)] bg-[var(--canvas)] px-3 py-2">
          <div className="flex items-center gap-2">
            {walking ? (
              // Ein Label, nicht zwei: Fußspuren + "Fußweg" sagen schon alles.
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-badge)] border border-[var(--line)] px-1.5 py-0.5 text-[12px] font-semibold text-[var(--ink-muted)]">
                <Icon name="footprints" size={13} />
                Fußweg
              </span>
            ) : (
              <>
                <LineBadge line={leg.line} product={leg.product} mot={leg.mot} />
                <span className="min-w-0 truncate text-[13px] font-medium text-[var(--ink)]">
                  Richtung {leg.destination || "–"}
                </span>
              </>
            )}
            <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap text-[12px] text-[var(--ink-muted)]">
              <Icon name="clock" size={12} />
              {leg.durationMin} min
            </span>
          </div>

          {leg.intermediate.length > 0 && (
            <button
              type="button"
              onClick={onToggleStops}
              aria-expanded={showStops}
              className="mt-1.5 min-h-8 text-left text-[12px] font-semibold text-[var(--brand)]"
            >
              {showStops ? "Zwischenhalte verbergen" : `${leg.intermediate.length} Zwischenhalte anzeigen`}
            </button>
          )}
        </div>

        {showStops && leg.intermediate.length > 0 && (
          <ol className="mt-1">
            {leg.intermediate.map((name, index) => (
              <li
                key={`${name}-${index}`}
                className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3"
              >
                <div className="relative flex items-start justify-center self-stretch py-1.5">
                  <span aria-hidden className="absolute inset-y-0 w-[3px] bg-[var(--ink)]" style={{ left: "50%", transform: "translateX(-50%)" }} />
                  <span className="relative size-1.5 rounded-full border border-[var(--ink-muted)] bg-[var(--surface)]" style={{ zIndex: 1 }} />
                </div>
                <span className="py-1 text-[13px] text-[var(--ink-muted)]">{name}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

/** Umstieg: ruhige Lücke mit Wartezeit statt Linie. */
function TransferGap({ waitMinutes }: { waitMinutes: number }) {
  return (
    <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
      <div className="relative flex flex-col items-center">
        <span aria-hidden className="absolute inset-y-0 w-[3px] bg-[var(--line)]" style={{ left: "50%", transform: "translateX(-50%)" }} />
        <span className="relative my-auto size-2 rounded-full border border-[var(--line)] bg-[var(--surface)]" style={{ zIndex: 1 }} />
      </div>
      <div className="py-2">
        <p className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-muted)]">
          <Icon name="repeat" size={12} />
          Umstieg{waitMinutes > 0 ? ` · ${waitMinutes} min Zeit` : ""}
        </p>
      </div>
    </div>
  );
}

/**
 * Detailansicht als durchgehendes Etappen-Diagramm (Spec 6.4):
 * Knoten je Halt, Linie je Fahrt, Gehweg gestrichelt, Umstieg als Lücke.
 */
export function DetailRail({
  connection,
  onClose,
  shareContext,
}: {
  connection: Connection;
  onClose: () => void;
  /** Start/Ziel/Datum/Zeit der offenen Suche, damit der Link reproduzierbar ist. */
  shareContext?: ShareContext;
}) {
  const [openLegs, setOpenLegs] = useState<Record<number, boolean>>({});
  const timeline = buildTimeline(connection);

  return (
    <section
      role="dialog"
      aria-label="Verbindungsdetails"
      className="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-t-[var(--radius-sheet)] bg-[var(--surface)] p-4 pb-6 shadow-[var(--shadow-sheet)] md:max-h-[calc(100dvh-7rem)] md:rounded-[var(--radius-sheet)] md:w-[420px]"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="text-[20px] font-bold tabular text-[var(--ink)]">
            {connection.depart} – {connection.arrive}
          </p>
          <p className="inline-flex items-center gap-1.5 text-[13px] text-[var(--ink-muted)]">
            <Icon name="clock" size={13} />
            {durationMin(connection)} min
            <Icon name="repeat" size={13} className="ml-1" />
            {connection.interchange === 0 ? "direkt" : `${connection.interchange}× umsteigen`}
          </p>
        </div>
        {/* Teilen und Schließen nebeneinander, gleiche Höhe wie in der Liste
            (Reload/X) — beide als quadratische Icon-Buttons. */}
        <div className="flex shrink-0 items-center gap-1">
          <ShareButton connection={connection} context={shareContext} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Details schließen"
            className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {timeline.map((step, index) => {
          if (step.kind === "stop") {
            return (
              <StopNode
                key={`stop-${index}`}
                name={step.name}
                platform={step.stop?.platform ?? null}
                clock={step.time}
                planned={step.planned}
                punctuality={step.stop?.punctuality ?? { kind: "unknown" }}
                role={step.role}
              />
            );
          }
          if (step.kind === "ride") {
            const legIndex = connection.legs.indexOf(step.leg);
            return (
              <RideSegment
                key={`ride-${index}`}
                leg={step.leg}
                walking={step.walking}
                showStops={Boolean(openLegs[legIndex])}
                onToggleStops={() =>
                  setOpenLegs((current) => ({ ...current, [legIndex]: !current[legIndex] }))
                }
              />
            );
          }
          return <TransferGap key={`transfer-${index}`} waitMinutes={step.waitMinutes} />;
        })}
      </div>

    </section>
  );
}
