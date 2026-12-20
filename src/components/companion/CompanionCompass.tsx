"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { MessageKey } from "@/i18n/messages";
import { useLocale, useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { bearingDegrees, distanceMeters } from "@/lib/geo";
import { parseCoords } from "@/lib/coords";
import { normalizeHeading } from "@/lib/compass";

/**
 * Peilkreise alle 5° (kurz), 15° (mittel) und 45° (lang) — als ein SVG-Ring,
 * der mit dem Geraetekurs mitdreht.
 */
const TICKS = Array.from({ length: 72 }, (_, index) => index * 5);

/**
 * Die vier Himmelsrichtungen auf dem Ring. Der aeussere Umschließer setzt die
 * Position (Tailwind-`translate`), die innere Beschriftung dreht sich gegen den
 * Ring zurueck, damit die Buchstaben aufrecht bleiben.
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
    wrapper: "left-1/2 top-[9%] -translate-x-1/2",
    strong: true,
  },
  {
    key: "E",
    label: "companion.compassE",
    wrapper: "right-[9%] top-1/2 -translate-y-1/2",
    strong: false,
  },
  {
    key: "S",
    label: "companion.compassS",
    wrapper: "bottom-[9%] left-1/2 -translate-x-1/2",
    strong: false,
  },
  {
    key: "W",
    label: "companion.compassW",
    wrapper: "left-[9%] top-1/2 -translate-y-1/2",
    strong: false,
  },
];

function distanceLabel(meters: number, locale: string): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
    meters / 1000,
  )} km`;
}

/** Winkel auf zwei Nachkommastellen — genug fuer die Drehung, lesbar im DOM. */
function deg(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Naechste Entsprechung von `next`, die von `prev` aus den kurzen Weg geht. */
function unwrapNearest(prev: number, next: number): number {
  let value = next;
  while (value - prev > 180) value -= 360;
  while (value - prev < -180) value += 360;
  return value;
}

/**
 * Winkel fuer eine CSS-Drehung, der ueber die 0/360-Grenze NICHT einmal
 * herumspult: der Wert laeuft stetig weiter, die Transition folgt immer dem
 * kuerzesten Weg. Ohne das drehte sich die Rose einmal komplett, sobald der
 * Kurs von 359° auf 1° springt.
 */
function useSmoothAngle(value: number): number {
  const [angle, setAngle] = useState(() => normalizeHeading(value));
  const ref = useRef(angle);
  useEffect(() => {
    const next = unwrapNearest(ref.current, value);
    ref.current = next;
    setAngle(next);
  }, [value]);
  return angle;
}

export interface CompanionCompassProps {
  /** Geraetekurs in Grad (0 = Norden) oder `null`, wenn kein Sensorwert vorliegt. */
  heading: number | null;
  /** Erlaubnis abgelehnt (iOS) — dann steht der Hinweis im Zentrum. */
  denied?: boolean;
  /** Ausrichtung der Karte als Ersatz, wenn der Sensor fehlt. */
  mapBearing: number;
  /** Links verdeckte Breite (Desktop: Such-/Begleiter-Spalte). */
  leftInset?: number;
  /** Unten verdeckte Hoehe (mobil: das aufgezogene Blatt). */
  bottomInset?: number;
  /** Eigene Position; ohne sie lässt sich keine Richtung rechnen. */
  position: { lat: number; lon: number } | null;
  /** Nächster Halt als "lon,lat" (EFA-Format). */
  targetCoords: string | null;
  targetName: string | null;
  onClose: () => void;
}

/**
 * Grosser, transparenter Kompass ueber der Karte: ein Peilring mit den
 * Himmelsrichtungen und eine Nadel zum naechsten Halt. Die Flaeche bleibt
 * durchsichtig und klickdurchlaessig — die Karte scheint durch und lässt sich
 * weiter bedienen; nur der Schliessen-Knopf faengt Tipps ab.
 *
 * Der Ring folgt dem Geraetekurs (Oberkante des Bildschirms), die Nadel der
 * Peilung zum Ziel relativ dazu. Ohne Sensor dient die Kartenausrichtung als
 * Ersatz; ohne Ortung bleibt der Ring stehen und das Zentrum sagt, warum.
 */
export function CompanionCompass({
  heading,
  denied = false,
  mapBearing,
  leftInset = 0,
  bottomInset = 0,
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

  const roseAngle = useSmoothAngle(-orientation);
  /* Nadel im Bildschirmkoordinatensystem: Peilung minus Ausrichtung. */
  const arrowAngle = useSmoothAngle(aiming ? aiming.bearing - orientation : 0);

  /* Windrose in der Sprache des Katalogs: N + O ergibt "NO", S + W "SW". */
  const winds = useMemo(() => {
    const n = t("companion.compassN");
    const e = t("companion.compassE");
    const s = t("companion.compassS");
    const w = t("companion.compassW");
    return [n, n + e, e, s + e, s, s + w, w, n + w];
  }, [t]);
  const wind = aiming ? winds[Math.round(aiming.bearing / 45) % 8] : null;

  return (
    <div
      data-testid="companion-compass"
      role="region"
      aria-label={t("companion.compassAria")}
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none"
    >
      {/*
        Sichtbarer Kartenbereich: die Raender, die Spalte (Desktop) bzw. das
        Blatt (mobil) verdecken. `container-type: size` macht `cqmin` zur
        kleineren Seite genau dieser Flaeche — Ring und Zentrum skalieren damit
        mit, ohne in Zahlen zu rechnen.
      */}
      <div
        data-testid="companion-compass-stage"
        className="absolute inset-0"
        style={
          {
            paddingLeft: leftInset,
            paddingBottom: bottomInset,
            containerType: "size",
          } as CSSProperties
        }
      >
        <div className="grid h-full w-full place-items-center">
          <div
            data-testid="companion-compass-ring"
            className="relative grid w-[min(92vmin,44rem)] place-items-center transition-transform duration-500 ease-out starting:[transform:scale(0.94)] motion-reduce:transition-none"
            style={{ width: "min(92cqmin, 44rem)", aspectRatio: "1" }}
          >
            {/* Peilring mit den Himmelsrichtungen — folgt dem Geraetekurs. */}
            <div
              aria-hidden
              data-testid="companion-compass-rose"
              className="absolute inset-0 transition-transform duration-200 ease-linear motion-reduce:transition-none"
              style={{ transform: `rotate(${deg(roseAngle)}deg)` }}
            >
              <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 h-full w-full text-[var(--ink)] opacity-55"
              >
                <circle
                  cx="50"
                  cy="50"
                  r="49"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="0.3"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="46.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="0.15"
                  strokeDasharray="0.5 1.6"
                  opacity="0.55"
                />
                {TICKS.map((angle) => {
                  const long = angle % 45 === 0;
                  const mid = angle % 15 === 0;
                  return (
                    <line
                      key={angle}
                      x1="50"
                      y1="1.7"
                      x2="50"
                      y2={long ? 7.5 : mid ? 5.4 : 4.1}
                      transform={`rotate(${angle} 50 50)`}
                      stroke="currentColor"
                      strokeWidth={long ? 0.55 : 0.3}
                      strokeLinecap="round"
                      opacity={long ? 0.9 : mid ? 0.7 : 0.45}
                    />
                  );
                })}
              </svg>

              {CARDINALS.map(({ key, label, wrapper, strong }) => (
                <span
                  key={key}
                  className={cn("absolute leading-none", wrapper)}
                >
                  <span
                    className={cn(
                      "block font-[family-name:var(--font-display)] font-bold",
                      strong
                        ? "text-[var(--brand)] text-3xl md:text-5xl"
                        : "text-2xl text-[var(--ink)] opacity-60 md:text-4xl",
                    )}
                    style={{ transform: `rotate(${deg(-roseAngle)}deg)` }}
                  >
                    {t(label)}
                  </span>
                </span>
              ))}
            </div>

            {/* Nadel zum naechsten Halt — relativ zur Blickrichtung. */}
            {aiming ? (
              <div
                aria-hidden
                data-testid="companion-compass-arrow"
                className="absolute inset-0 transition-transform duration-300 ease-out motion-reduce:transition-none"
                style={{ transform: `rotate(${deg(arrowAngle)}deg)` }}
              >
                <svg
                  viewBox="0 0 100 100"
                  className="h-full w-full text-[var(--brand)]"
                  style={{
                    filter:
                      "drop-shadow(0 0 5px color-mix(in srgb, var(--brand) 45%, transparent))",
                  }}
                >
                  <path d="M50 2.5 56 45 50 41 44 45z" fill="currentColor" />
                </svg>
              </div>
            ) : null}

            {/* Zentrum: frostige Scheibe statt fester Flaeche — Karte bleibt
                sichtbar, Text bleibt lesbar. */}
            <div
              className="absolute left-1/2 top-1/2 grid h-[min(42vmin,15rem)] w-[min(42vmin,15rem)] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[var(--line)] px-3 text-center shadow-[var(--shadow-panel)]"
              style={{
                width: "min(42cqmin, 15rem)",
                height: "min(42cqmin, 15rem)",
                background:
                  "color-mix(in srgb, var(--surface) 78%, transparent)",
                backdropFilter: "blur(10px)",
              }}
            >
              {aiming ? (
                <>
                  <p
                    data-testid="companion-compass-hint"
                    className="tabular text-3xl font-bold leading-none text-[var(--ink)] md:text-4xl"
                  >
                    {distanceLabel(aiming.distance, locale)}
                  </p>
                  {targetName ? (
                    <p className="mt-1 max-w-[88%] truncate text-xs font-semibold text-[var(--ink)] md:text-sm">
                      {targetName}
                    </p>
                  ) : null}
                  <p
                    data-testid="companion-compass-wind"
                    className="mt-1 text-[0.6875rem] font-bold uppercase tracking-wide text-[var(--brand)] md:text-xs"
                  >
                    <span className="tabular">{wind}</span>
                    <span className="ml-1 tabular opacity-70">
                      {Math.round(aiming.bearing)}°
                    </span>
                  </p>
                </>
              ) : (
                <p
                  data-testid="companion-compass-hint"
                  className="px-3 text-xs font-semibold text-[var(--ink-muted)] md:text-sm"
                >
                  {!position
                    ? t("companion.compassNoLocation")
                    : t("companion.compassNoTarget")}
                </p>
              )}
              {!live ? (
                <p
                  data-testid="companion-compass-source"
                  className={cn(
                    "absolute bottom-[12%] text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]",
                  )}
                >
                  {denied
                    ? t("companion.compassDenied")
                    : t("companion.compassMapHeading")}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label={t("companion.compassClose")}
        title={t("companion.compassClose")}
        className="pointer-events-auto absolute right-3 top-3 grid size-10 place-items-center rounded-full border border-[var(--line)] text-[var(--ink)] shadow-[var(--shadow-panel)] backdrop-blur transition-transform duration-150 ease-out active:scale-95 motion-reduce:transition-none"
        style={{ background: "color-mix(in srgb, var(--surface) 80%, transparent)" }}
      >
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}
