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
import { PAD_TOP } from "@/components/map/fitPadding";
import { cn } from "@/lib/cn";
import { bearingDegrees, distanceMeters } from "@/lib/geo";
import { parseCoords } from "@/lib/coords";
import { placePrefix, shortStopName } from "@/lib/efaPlace";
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

/** Weicher Hof hinter der Schrift — lesbar ueber der Karte, ohne Panel. */
const HALO: CSSProperties = {
  textShadow:
    "0 1px 12px color-mix(in srgb, var(--surface) 90%, transparent), 0 1px 2px color-mix(in srgb, var(--surface) 80%, transparent)",
};

/** Schrift etwas transparent, der Hof bleibt kraeftig. */
const INK_SOFT: CSSProperties = {
  ...HALO,
  color: "color-mix(in srgb, var(--ink) 82%, transparent)",
};
const MUTED_SOFT: CSSProperties = {
  ...HALO,
  color: "color-mix(in srgb, var(--ink-muted) 85%, transparent)",
};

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
  /** Erlaubnis abgelehnt (iOS) — dann steht der Hinweis unter dem Ziel. */
  denied?: boolean;
  /** Ausrichtung der Karte als Ersatz, wenn der Sensor fehlt. */
  mapBearing: number;
  /** Links verdeckte Breite (Desktop: Such-/Begleiter-Spalte). */
  leftInset?: number;
  /** Oben verdeckte Hoehe (mobil: Suchmaske). */
  topInset?: number;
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
 * Himmelsrichtungen und ein Pfeil zum naechsten Halt. Die Flaeche ist
 * klickdurchlaessig — die Karte scheint durch und bleibt bedienbar, nur der
 * Schliessen-Knopf faengt Tipps ab.
 *
 * Der Ring zentriert sich GENAU auf den Punkt, auf den die Kamera schaut (der
 * eigene Standort beim Folgen): dieselben Raender wie der Karten-Fokus
 * (`leftInset`/`topInset`+`PAD_TOP`/`bottomInset`). Entfernung und Ziel stehen
 * IM Ring, aber unter dem Mittelpunkt — der eigene Standortpunkt bleibt oben
 * frei sichtbar.
 *
 * Der Ring folgt dem Geraetekurs (Oberkante des Bildschirms), der Pfeil der
 * Peilung zum Ziel relativ dazu. Ohne Sensor dient die Kartenausrichtung als
 * Ersatz; ohne Ortung bleibt der Ring stehen und der Hinweis sagt, warum.
 */
export function CompanionCompass({
  heading,
  denied = false,
  mapBearing,
  leftInset = 0,
  topInset = 0,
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
  /* Pfeil im Bildschirmkoordinatensystem: Peilung minus Ausrichtung. */
  const arrowAngle = useSmoothAngle(aiming ? aiming.bearing - orientation : 0);

  /*
    EFA schreibt den Namen als "Ort, Haltestelle" ("Tramin an der Weinstraße,
    Bahnhof Neumarkt - Tramin"). Im Kompass steht der Haltestellenteil gross und
    der Ort klein darunter — wie im Abfahrtskopf (Wunsch 21.12.). Namen ohne
    Komma bleiben unveraendert.
  */
  const targetLabel = targetName ? shortStopName(targetName) : null;
  const targetPlace = targetName ? placePrefix(targetName) : null;

  return (
    <div
      data-testid="companion-compass"
      role="region"
      aria-label={t("companion.compassAria")}
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none"
    >
      {/*
        Insets wie beim Karten-Fokus: links die Spalte, oben die Suchmaske
        (plus `PAD_TOP`, der Rand, den `fitPadding` mitrechnet), unten das
        Blatt. Der Innenraum ist damit derselbe sichtbare Streifen, auf den die
        Kamera zentriert — deshalb sitzt die Ringmitte auf dem Standortpunkt.
      */}
      <div
        data-testid="companion-compass-stage"
        className="absolute inset-0"
        style={{
          paddingLeft: leftInset,
          paddingTop: topInset + PAD_TOP,
          paddingBottom: bottomInset,
        }}
      >
        <div className="relative h-full w-full">
          {/*
            Ringflaeche = sichtbarer Streifen. `container-type: size` macht
            `cqmin` zur kleineren Seite genau dieser Flaeche, damit der Ring
            ohne Zahlen mitskaliert.
          */}
          <div
            data-testid="companion-compass-ringarea"
            className="absolute inset-0 grid place-items-center"
            style={{ containerType: "size" } as CSSProperties}
          >
            <div
              data-testid="companion-compass-ring"
              className="relative grid w-[min(92vmin,40rem)] place-items-center transition-transform duration-500 ease-out starting:[transform:scale(0.94)] motion-reduce:transition-none"
              style={{ width: "min(92cqmin, 40rem)", aspectRatio: "1" }}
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
                  <span key={key} className={cn("absolute leading-none", wrapper)}>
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

              {/* Dezenter Pfeil zum naechsten Halt — im Icon-Stil der App
                  (runde Kappen), mit Abstand zum Zentrum. */}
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
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M50 41V22" />
                    <path d="M46 26.5 50 22l4 4.5" />
                  </svg>
                </div>
              ) : null}

              {/*
                Kein eigener Mittelpunkt: der Ring zeichnet selbst keinen Punkt.
                Der Kartenmarker (`.user-dot`) liegt ohnehin dort, wo die Kamera
                schaut — und der Pfeil beginnt mit Abstand zum Zentrum, deckt ihn
                also nicht zu (Wunsch 21.12.).
              */}

              {/*
                Entfernung und Ziel dicht beieinander im Ring, deutlich UNTER
                dem Mittelpunkt — der eigene Standortpunkt bleibt oben frei.
                Leicht transparente Schrift mit kraeftigem Hof. Der Block bleibt
                schmal (62 % des Rings), damit kein Buchstabe der drehenden
                Rose hineinragt. Kein Panel.
              */}
              <div className="absolute left-1/2 top-[70%] w-full max-w-[62%] -translate-x-1/2 -translate-y-1/2 text-center">
                {aiming ? (
                  <p
                    data-testid="companion-compass-hint"
                    className="tabular text-sm font-semibold leading-tight md:text-base"
                    style={INK_SOFT}
                  >
                    {distanceLabel(aiming.distance, locale)}
                  </p>
                ) : (
                  <p
                    data-testid="companion-compass-hint"
                    className="text-xs font-semibold md:text-sm"
                    style={MUTED_SOFT}
                  >
                    {!position
                      ? t("companion.compassNoLocation")
                      : t("companion.compassNoTarget")}
                  </p>
                )}
                {targetLabel ? (
                  /*
                    Das Symbol steht als INLINE-Element direkt vor dem Namen —
                    bei zentriertem, umbrechendem Text bliebe es sonst am
                    linken Rand der Zeile stehen statt neben dem Namen.
                  */
                  <p
                    data-testid="companion-compass-target"
                    className="mx-auto mt-0.5 line-clamp-2 max-w-full text-xs font-semibold leading-tight md:text-sm"
                    style={INK_SOFT}
                  >
                    <Icon
                      name="map-pin"
                      size={12}
                      className="mr-1 align-[-0.125em] text-[var(--brand)]"
                    />
                    {targetLabel}
                  </p>
                ) : null}
                {targetPlace ? (
                  <p
                    data-testid="companion-compass-place"
                    className="mx-auto max-w-full text-[0.625rem] leading-tight md:text-xs"
                    style={MUTED_SOFT}
                  >
                    {targetPlace}
                  </p>
                ) : null}
                {!live ? (
                  <p
                    data-testid="companion-compass-source"
                    className="mt-0.5 text-[0.625rem] font-semibold uppercase tracking-wide"
                    style={MUTED_SOFT}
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
