"use client";

import { useMemo } from "react";
import type { MessageKey } from "@/i18n/messages";
import { useLocale, useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { bearingDegrees, distanceMeters } from "@/lib/geo";
import { parseCoords } from "@/lib/coords";
import { normalizeHeading } from "@/lib/compass";

/**
 * Die vier Himmelsrichtungen auf der Rose. Der Umschließer setzt die Position
 * (per Tailwind-`translate`), die innere Beschriftung dreht sich gegen die
 * Rose zurück, damit die Buchstaben aufrecht bleiben.
 */
const CARDINALS: ReadonlyArray<{
  key: string;
  label: MessageKey;
  wrapper: string;
  strong: boolean;
}> = [
  {
    key: "N",
    label: "companion.compassN",
    wrapper: "left-1/2 top-[3px] -translate-x-1/2",
    strong: true,
  },
  {
    key: "E",
    label: "companion.compassE",
    wrapper: "right-[3px] top-1/2 -translate-y-1/2",
    strong: false,
  },
  {
    key: "S",
    label: "companion.compassS",
    wrapper: "left-1/2 bottom-[3px] -translate-x-1/2",
    strong: false,
  },
  {
    key: "W",
    label: "companion.compassW",
    wrapper: "left-[3px] top-1/2 -translate-y-1/2",
    strong: false,
  },
];

function distanceLabel(meters: number, locale: string): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
    meters / 1000,
  )} km`;
}

export interface CompanionCompassProps {
  /** Gerätekurs in Grad (0 = Norden) oder `null`, wenn kein Sensorwert vorliegt. */
  heading: number | null;
  /** Erlaubnis abgelehnt (iOS) — dann steht der Hinweis im Kopf. */
  denied?: boolean;
  /** Ausrichtung der Karte als Ersatz, wenn der Sensor fehlt. */
  mapBearing: number;
  /**
   * Breite, die links von der Karte verdeckt ist (Desktop: Such-/Begleiter-
   * Spalte). Der Kompass zentriert sich dann ueber dem sichtbaren Feld.
   */
  leftInset?: number;
  /** Eigene Position; ohne sie lässt sich keine Richtung rechnen. */
  position: { lat: number; lon: number } | null;
  /** Nächster Halt als "lon,lat" (EFA-Format). */
  targetCoords: string | null;
  targetName: string | null;
  onClose: () => void;
}

/**
 * Kompass über der Karte: Rose mit den Himmelsrichtungen und ein Pfeil zum
 * nächsten Halt. Die Rose folgt dem Gerätekurs (Oberkante des Bildschirms);
 * ohne Sensorwert dient die Kartenausrichtung als Ersatz, damit die Nadel nie
 * grundlos stillsteht. Fehlt die Ortung, bleibt nur die Rose — der Hinweis
 * darunter sagt, warum.
 */
export function CompanionCompass({
  heading,
  denied = false,
  mapBearing,
  leftInset = 0,
  position,
  targetCoords,
  targetName,
  onClose,
}: CompanionCompassProps) {
  const t = useT();
  const locale = useLocale();

  const live = heading != null;
  /* Kurs der Bildschirmoberkante: Sensor bevorzugt, sonst die Karte. */
  const orientation = normalizeHeading(heading ?? mapBearing);

  const aiming = useMemo(() => {
    const target = parseCoords(targetCoords);
    if (!position || !target) return null;
    return {
      bearing: bearingDegrees(position, target),
      distance: distanceMeters(position, target),
    };
  }, [position, targetCoords]);

  /* Der Pfeil steht im Bildschirmkoordinatensystem: Peilung minus Ausrichtung. */
  const arrow = aiming ? normalizeHeading(aiming.bearing - orientation) : null;

  const hint = aiming
    ? distanceLabel(aiming.distance, locale)
    : !position
      ? t("companion.compassNoLocation")
      : t("companion.compassNoTarget");

  return (
    <div
      data-testid="companion-compass"
      role="region"
      aria-label={t("companion.compassAria")}
      className="pointer-events-auto absolute top-3 z-10 -translate-x-1/2"
      style={{ left: `calc(50% + ${leftInset / 2}px)` }}
    >
      <div className="w-36 rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)] p-2.5 shadow-[var(--shadow-panel)]">
        <div className="flex items-center justify-between gap-1">
          <p
            data-testid="companion-compass-source"
            className="text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]"
          >
            {live
              ? t("companion.compass")
              : denied
                ? t("companion.compassDenied")
                : t("companion.compassMapHeading")}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("companion.compassClose")}
            title={t("companion.compassClose")}
            className="-mr-1 grid size-7 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={14} />
          </button>
        </div>

        <div
          data-testid="companion-compass-dial"
          className="relative mx-auto mt-1 size-[6.5rem]"
        >
          <span
            aria-hidden
            className="absolute inset-0 rounded-full border border-[var(--line)]"
          />
          {/* Rose: der Kurs dreht die Scheibe, die Beschriftung bleibt aufrecht. */}
          <div
            aria-hidden
            data-testid="companion-compass-rose"
            className="absolute inset-0"
            style={{ transform: `rotate(${-orientation}deg)` }}
          >
            {CARDINALS.map(({ key, label, wrapper, strong }) => (
              <span key={key} className={cn("absolute", wrapper)}>
                <span
                  className={cn(
                    "block text-[0.6875rem] font-bold leading-none",
                    strong ? "text-[var(--brand)]" : "text-[var(--ink-muted)]",
                  )}
                  style={{ transform: `rotate(${orientation}deg)` }}
                >
                  {t(label)}
                </span>
              </span>
            ))}
          </div>

          {arrow != null ? (
            <span
              aria-hidden
              data-testid="companion-compass-arrow"
              className="absolute inset-0 m-auto flex size-[4.5rem] items-center justify-center text-[var(--brand)]"
              style={{ transform: `rotate(${arrow}deg)` }}
            >
              <svg viewBox="0 0 24 24" width={72} height={72}>
                <path d="M12 2.5 15.5 12 12 10.4 8.5 12z" fill="currentColor" />
              </svg>
            </span>
          ) : null}

          <span
            aria-hidden
            className="absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--brand)]"
          />
        </div>

        {targetName ? (
          <p className="mt-1.5 flex items-center justify-center gap-1 text-center text-xs font-semibold text-[var(--ink)]">
            <Icon
              name="map-pin"
              size={12}
              className="shrink-0 text-[var(--brand)]"
            />
            <span className="truncate">{targetName}</span>
          </p>
        ) : null}
        <p
          data-testid="companion-compass-hint"
          className="mt-0.5 text-center text-[0.6875rem] tabular text-[var(--ink-muted)]"
        >
          {hint}
        </p>
      </div>
    </div>
  );
}
