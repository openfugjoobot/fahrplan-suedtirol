"use client";

import { useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { PunctualityLabel } from "@/components/ui/StatusDot";
import { LineBadge } from "@/components/ui/LineBadge";
import { Icon } from "@/components/ui/Icon";
import { motColor, motKind, motKindFromModeType } from "@/components/ui/mot";
import { connectionMinutes, formatDuration } from "@/lib/duration";
import { buildTimeline } from "./buildTimeline";
import { ShareButton, type ShareContext } from "@/components/results/ShareButton";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";

function PlatformNote({ platform }: { platform: string | null }) {
  if (!platform) return null;
  return (
    <span className="text-[12px] text-[var(--ink-muted)]">Gleis {platform}</span>
  );
}

/** Eine Achse für alle Blöcke: senkrechte Linie, exakt in der Mitte der 18-px-Spalte. */
const AXIS_CLASS = "fp-axis-draw absolute top-0 bottom-0 w-[3px]";
const AXIS_STYLE = { left: "9px", marginLeft: "-1.5px" } as const;

/** Ein Halt im Diagramm: Knoten + Name + Zeit. */
function StopNode({
  name,
  platform,
  clock,
  planned,
  hasRealtime,
  punctuality,
  role,
  index = 0,
}: {
  name: string;
  platform: string | null;
  clock: string | null;
  planned: string | null;
  /** Nur mit echter Echtzeit darf „pünktlich" stehen. */
  hasRealtime: boolean;
  punctuality: Parameters<typeof PunctualityLabel>[0]["punctuality"];
  role: "start" | "interchange" | "end";
  /** Position im Diagramm — taktet das Einblenden der Knoten. */
  index?: number;
}) {
  /*
    Knoten wie auf der Karte (MapView, Route): Start ist der gefüllte
    Brand-Punkt mit weißem Halo, Ziel ein Ring mit Brand-Rand und heller Mitte,
    Umstieg ein kleiner Ring. Nur größer — im Diagramm muss man sie ohne
    Zoom erkennen.
  */
  const nodeClass =
    role === "end"
      ? "size-4 border-[3px] border-[var(--brand)] bg-[var(--surface)] ring-2 ring-[var(--surface)]"
      : role === "start"
        ? "size-4 border-0 bg-[var(--brand)] ring-[3px] ring-[var(--surface)]"
        : "size-3 border-2 border-[var(--brand)] bg-[var(--surface)] ring-2 ring-[var(--surface)]";

  return (
    <div className="relative grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3">
      {/* Knoten sitzt auf der Achse; die Linie läuft vor und hinter ihm weiter,
          damit keine Lücke zwischen den Schritten entsteht. */}
      <div className="relative flex justify-center self-stretch">
        <span aria-hidden className={`${AXIS_CLASS} bg-[var(--ink)]`} style={AXIS_STYLE} />
        <span
          data-testid={`timeline-node-${role}`}
          className={`fp-node-in relative mt-1 size-4 shrink-0 rounded-full ${nodeClass}`}
          style={{ zIndex: 1, "--i": index } as React.CSSProperties}
        />
      </div>
      <div className="min-w-0 pb-1">
        <p className="break-words text-[15px] font-semibold text-[var(--ink)]">{name}</p>
        <div className="flex flex-wrap items-center gap-x-2">
          <PlatformNote platform={platform} />
        </div>
      </div>
      <div className="whitespace-nowrap text-right">
        {/*
          Dieselbe Zeit-Regel wie Liste und Abfahrten (lib/timeLabel):
          Echtzeit + pünktlich -> „pünktlich", Echtzeit + Verspätung ->
          Planzeit + +N, keine Echtzeit -> nur die Planzeit.
        */}
        {/*
          Maßgeblich ist `punctuality.kind` (nur „known“ = echte Prognose aus
          EFA `monitored`). Ohne Prognose steht unten die Planzeit, auch wenn
          EFA eine Pseudo-Echtzeit mitschickt. Verfrühung zählt wie Verspätung:
          oben Echtzeit, unten Planzeit + Vorzeichen.
        */}
        {(() => {
          const hasForecast = punctuality.kind === "known";
          const delta = hasForecast ? punctuality.delayMin : 0;
          return (
            <>
              <p className="text-[15px] font-bold tabular text-[var(--ink)]">
                {hasForecast ? (clock ?? planned ?? "–") : (planned ?? clock ?? "–")}
              </p>
              {hasForecast && delta !== 0 ? (
                <p className="flex items-baseline justify-end gap-1 text-[12px] tabular text-[var(--ink-muted)]">
                  {planned}
                  <span className="font-bold" style={{ color: "var(--delay)" }}>
                    {delta > 0 ? `+${delta}` : delta}
                  </span>
                </p>
              ) : hasForecast ? (
                <p className="text-[12px] font-semibold text-[var(--ok)]">pünktlich</p>
              ) : planned ? (
                <p className="text-[12px] tabular text-[var(--ink-muted)]">{planned === clock ? null : planned}</p>
              ) : null}
            </>
          );
        })()}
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
  index = 0,
}: {
  leg: Leg;
  walking: boolean;
  showStops: boolean;
  onToggleStops: () => void;
  /** Position im Diagramm — Zwischenhalte takten daran weiter. */
  index?: number;
}) {
  // Etappenlinie in der Verkehrsmittelfarbe (gleiche Regel wie das Badge).
  const kind = motKindFromModeType(leg.modeType) ?? motKind(leg.mot);
  const lineColor = motColor(kind);
  const lineBackground = walking
    ? `repeating-linear-gradient(to bottom, ${lineColor} 0 4px, transparent 4px 8px)`
    : lineColor;

  return (
    <>
      {/* Fahrtzeile: Achse + Etappenkarte. Die linke Zelle trägt die Linie, die
          rechte die Karte. Zwischenhalte folgen darunter in denselben Spalten. */}
      <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
        <div className="relative flex justify-center">
          <span aria-hidden className={AXIS_CLASS} style={{ ...AXIS_STYLE, background: lineBackground }} />
        </div>

        {/* Farbbalken links: die Kette der Verkehrsmittel ist schon am Rand
            ablesbar, ohne dass man die Badges liest. */}
        <div data-testid="leg-card" className="relative mb-1 overflow-hidden rounded-[var(--radius-field)] bg-[var(--canvas)] py-2 pl-3.5 pr-3">
          <span
            data-testid="leg-bar"
            aria-hidden
            className="absolute inset-y-0 left-0 w-[3px]"
            style={{ background: lineColor }}
          />
          <div className="flex items-center gap-2">
            {walking ? (
              // Fußweg als Linie wie jede andere: gleiche Badge-Höhe, Icon davor.
              // „Fußweg" bleibt als Text dahinter, damit die Etappe lesbar ist.
              <>
                <LineBadge
                  line=""
                  product={leg.product}
                  modeType={leg.modeType}
                  code={leg.code}
                  durationMin={leg.durationMin}
                  icon
                />
                <span className="min-w-0 truncate text-[13px] font-medium text-[var(--ink)]">Fußweg</span>
              </>
            ) : (
              <>
                <LineBadge
                  line={leg.line}
                  product={leg.product}
                  mot={leg.mot}
                  modeType={leg.modeType}
                  symbol={leg.symbol}
                  code={leg.code}
                  icon
                />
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
      </div>

      {showStops && leg.intermediate.length > 0 && (
        <ol className="contents">
          {leg.intermediate.map((name, index) => (
            <li key={`${name}-${index}`} className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
              <div className="relative flex justify-center self-stretch">
                <span aria-hidden className={AXIS_CLASS} style={{ ...AXIS_STYLE, background: lineColor }} />
                <span
                  className="fp-node-in relative my-1.5 size-1.5 rounded-full border border-[var(--ink-muted)] bg-[var(--surface)]"
                  style={{ zIndex: 1, "--i": index } as React.CSSProperties}
                />
              </div>
              <span className="py-1 text-[13px] text-[var(--ink-muted)]">{name}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** Umstieg: ruhige Lücke mit Wartezeit statt Linie. */
function TransferGap({ waitMinutes }: { waitMinutes: number }) {
  return (
    <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
      {/*
        Echte Lücke: oben und unten endet die Achse mit einem Stummel, in der
        Mitte steht nur ein gedämpfter gestrichelter Strich. Dadurch sind zwei
        Teilstrecken optisch getrennt — vorher lief die Linie durch und alles
        wirkte wie eine einzige Fahrt.
      */}
      <div data-testid="timeline-gap" className="relative flex flex-col items-center">
        <span aria-hidden className="fp-axis-draw absolute left-[9px] top-0 h-2 w-[3px] -translate-x-1/2 bg-[var(--line)]" />
        <span
          aria-hidden
          className="my-1 h-[22px] w-[3px] -translate-x-0 rounded-full"
          style={{
            background: "repeating-linear-gradient(to bottom, var(--line) 0 3px, transparent 3px 6px)",
          }}
        />
        <span aria-hidden className="fp-axis-draw absolute bottom-0 left-[9px] h-2 w-[3px] -translate-x-1/2 bg-[var(--line)]" />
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
  backLabel,
  nav,
}: {
  connection: Connection;
  onClose: () => void;
  /**
   * Blättern zwischen den Verbindungen der Liste: rechts der Detailfläche ein
   * schmaler Streifen, dessen Pfeile auf die Zeile davor/danach zeigen. Damit
   * hängt das Detail sichtbar an der Liste, statt ein eigener Kasten zu sein.
   */
  nav?: {
    index: number;
    total: number;
    onPrev: () => void;
    onNext: () => void;
  };
  /** Start/Ziel/Datum/Zeit der offenen Suche, damit der Link reproduzierbar ist. */
  shareContext?: ShareContext;
  /**
   * Mobil: statt eines X ein Zurück-Pfeil mit Beschriftung. Das Detail hat die
   * Liste ersetzt — „schließen" würde die ganze Ergebnisansicht verwerfen,
   * „zurück" heißt: Liste wieder her, Route bleibt.
   */
  backLabel?: string;
}) {
  const [openLegs, setOpenLegs] = useState<Record<number, boolean>>({});
  const timeline = buildTimeline(connection);

  return (
    <Sheet
      role="dialog"
      ariaLabel="Verbindungsdetails"
      className="pointer-events-auto relative rounded-none md:rounded-[var(--radius-sheet)]"
    >
      <SheetHeader className="px-4 pt-1.5 pb-2.5">
        <div className="min-w-0 flex-1">
          {/* Referenz-Kopfzeile: 15px Titel, 12px Unterzeile, 12px Abstand oben. */}
          <p className="truncate text-[15px] font-semibold leading-tight tabular text-[var(--ink)]">
            {connection.depart} – {connection.arrive}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1.5 text-[12px] leading-tight text-[var(--ink-muted)]">
            <Icon name="clock" size={12} />
            {formatDuration(connectionMinutes(connection.legs))}
            <Icon name="repeat" size={12} className="ml-1" />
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
            aria-label={backLabel ? backLabel : "Details schließen"}
            className={cn(
              "grid h-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]",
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
        </div>
      </SheetHeader>

      {nav && (
        /*
          Blätterleiste am rechten Rand der Detailfläche (Desktop). Sie sitzt
          im Rand, nicht über dem Inhalt, und braucht deshalb etwas Padding
          rechts am Body — siehe `pr-12` unten.
        */
        <div className="pointer-events-none absolute right-1.5 top-0 z-10 flex h-full flex-col items-center justify-center gap-1.5">
          <button
            type="button"
            data-testid="detail-prev"
            disabled={nav.index === 0}
            onClick={nav.onPrev}
            aria-label="vorherige Verbindung"
            title="Vorherige Verbindung"
            className="pointer-events-auto grid size-8 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)] disabled:opacity-30 md:size-7"
          >
            <Icon name="chevron-up" size={15} />
          </button>
          <span className="text-center text-[10px] leading-none text-[var(--ink-muted)] tabular">
            {nav.index + 1}/{nav.total}
          </span>
          <button
            type="button"
            data-testid="detail-next"
            disabled={nav.index === nav.total - 1}
            onClick={nav.onNext}
            aria-label="nächste Verbindung"
            title="Nächste Verbindung"
            className="pointer-events-auto grid size-8 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)] disabled:opacity-30 md:size-7"
          >
            <Icon name="chevron-down" size={15} />
          </button>
        </div>
      )}

      <SheetBody className={cn("pb-6 pt-2", nav ? "pl-4 pr-11" : "px-4")}>
        {timeline.map((step, index) => {
          if (step.kind === "stop") {
            return (
              <StopNode
                key={`stop-${index}`}
                name={step.name}
                platform={step.stop?.platform ?? null}
                clock={step.time}
                planned={step.planned}
                hasRealtime={step.hasRealtime}
                punctuality={step.stop?.punctuality ?? { kind: "unknown" }}
                role={step.role}
                index={index}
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
                index={index}
                onToggleStops={() =>
                  setOpenLegs((current) => ({ ...current, [legIndex]: !current[legIndex] }))
                }
              />
            );
          }
          return <TransferGap key={`transfer-${index}`} waitMinutes={step.waitMinutes} />;
        })}
      </SheetBody>
    </Sheet>
  );
}
