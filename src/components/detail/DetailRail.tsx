"use client";

import { useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { PunctualityLabel } from "@/components/ui/StatusDot";
import { LineBadge } from "@/components/ui/LineBadge";
import { buildTimeline } from "./buildTimeline";

function durationMin(connection: Connection): string {
  return connection.duration.replace(/^00:/, "").replace(/^0/, "");
}

function PlatformNote({ platform }: { platform: string | null }) {
  if (!platform) return null;
  return <span className="text-[12px] text-[var(--ink-muted)]">Gleis {platform}</span>;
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
    <div className="grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3">
      <div className="flex h-full justify-center">
        <span className={`mt-1.5 size-3 shrink-0 rounded-full border-2 ${nodeClass}`} />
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

/** Fahrtabschnitt: Linie plus kompakte Etappeninfo. */
function RideSegment({ leg, walking }: { leg: Leg; walking: boolean }) {
  const lineColor = walking ? "var(--ink-muted)" : "var(--ink)";
  return (
    <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
      <div className="flex justify-center">
        <span
          className="w-[3px] rounded-full"
          style={{
            background: walking
              ? `repeating-linear-gradient(to bottom, ${lineColor} 0 4px, transparent 4px 8px)`
              : lineColor,
            minHeight: 44,
          }}
        />
      </div>
      <div className="mb-1 rounded-[var(--radius-field)] bg-[var(--canvas)] px-3 py-2">
        <div className="flex items-center gap-2">
          {walking ? (
            <span className="rounded-[var(--radius-badge)] border border-[var(--line)] px-1.5 py-0.5 text-[12px] font-semibold text-[var(--ink-muted)]">
              Fußweg
            </span>
          ) : (
            <LineBadge line={leg.line} product={leg.product} mot={leg.mot} />
          )}
          <span className="min-w-0 truncate text-[13px] font-medium text-[var(--ink)]">
            {walking ? "zu Fuß" : `Richtung ${leg.destination || "–"}`}
          </span>
          <span className="ml-auto whitespace-nowrap text-[12px] text-[var(--ink-muted)]">{leg.durationMin} min</span>
        </div>
      </div>
    </div>
  );
}

/** Umstieg: ruhige Lücke mit Wartezeit statt Linie. */
function TransferGap({ waitMinutes }: { waitMinutes: number }) {
  return (
    <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
      <div className="flex flex-col items-center">
        <span className="w-[3px] flex-1 bg-[var(--line)]" />
        <span className="size-2 rounded-full border border-[var(--line)] bg-[var(--surface)]" />
        <span className="w-[3px] flex-1 bg-[var(--line)]" />
      </div>
      <div className="py-2">
        <p className="text-[12px] text-[var(--ink-muted)]">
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
export function DetailRail({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  const [showStops, setShowStops] = useState(false);
  const timeline = buildTimeline(connection);
  const totalIntermediate = connection.legs.reduce((sum, leg) => sum + leg.intermediate.length, 0);

  return (
    <section
      role="dialog"
      aria-label="Verbindungsdetails"
      className="pointer-events-auto flex max-h-full w-full flex-col overflow-y-auto rounded-[var(--radius-sheet)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sheet)] md:w-[360px]"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="text-[20px] font-bold tabular text-[var(--ink)]">
            {connection.depart} – {connection.arrive}
          </p>
          <p className="text-[13px] text-[var(--ink-muted)]">
            {durationMin(connection)} min · {connection.interchange === 0 ? "direkt" : `${connection.interchange}× umsteigen`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Details schließen"
          className="grid size-9 place-items-center rounded-full text-[20px] leading-none text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
        >
          ×
        </button>
      </div>

      <div className="mt-2">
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
            return <RideSegment key={`ride-${index}`} leg={step.leg} walking={step.walking} />;
          }
          return <TransferGap key={`transfer-${index}`} waitMinutes={step.waitMinutes} />;
        })}
      </div>

      {totalIntermediate > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowStops((previous) => !previous)}
            aria-expanded={showStops}
            className="mt-3 flex min-h-11 items-center gap-1.5 border-y border-[var(--line)] py-2 text-left text-[13px] font-semibold text-[var(--brand)]"
          >
            {totalIntermediate} Zwischenhalte {showStops ? "verbergen" : "anzeigen"}
          </button>
          {showStops && (
            <ul className="pb-1 pt-1">
              {connection.legs.flatMap((leg) =>
                leg.intermediate.map((name, index) => (
                  <li key={`${name}-${index}`} className="flex items-center gap-2 py-0.5 text-[13px] text-[var(--ink)]">
                    <span className="size-1.5 shrink-0 rounded-full border border-[var(--ink-muted)]" />
                    {name}
                  </li>
                )),
              )}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
