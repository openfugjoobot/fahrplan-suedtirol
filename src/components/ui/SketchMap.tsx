"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Skizzenkarte: Platzhalter im Sheet, solange Ergebnisse rechnen.
 *
 * Kein Spinner und keine leere Fläche, sondern eine gezeichnete Karte — Straßen-
 * raster, ein Fluss, ein paar Haltestellenpunkte, eine Route, die sich selbst
 * zeichnet. Sie sagt drei Dinge auf einmal: es kommt eine Karte, es kommen
 * Punkte, es wird gerade eine Verbindung gerechnet. Und weil die Form dieselbe
 * ist wie die echte Karte darunter, wirkt der Wechsel nachher nicht wie ein
 * Bruch.
 *
 * Alles CSS/SVG — kein Canvas, keine Tile-Anfragen, kein zusätzliches Bild.
 */
export function SketchMap({
  label = "Wird geladen",
  className,
  compact = false,
}: {
  /** Klartext für Screenreader und die Statuszeile. */
  label?: string;
  className?: string;
  /** Weniger Höhe für kleine Sheets. */
  compact?: boolean;
}) {
  // Sekunden mitzählen: man sieht, dass gearbeitet wird, nicht nur, dass es hängt.
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn(
        "relative isolate overflow-hidden rounded-[var(--radius-field)]",
        "bg-[var(--canvas)]",
        compact ? "h-24" : "min-h-[168px] flex-1",
        className,
      )}
    >
      <svg
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="absolute inset-0 size-full"
      >
        {/* Straßenraster: sehr leicht, damit es als Karte lesbar ist und nicht als Muster. */}
        <g stroke="var(--line)" strokeWidth="1" opacity="0.85">
          <path d="M-20 60 H340" />
          <path d="M-20 132 H340" />
          <path d="M96 -20 V220" />
          <path d="M210 -20 V220" />
          <path d="M-20 30 H340" opacity="0.5" />
          <path d="M150 -20 V220" opacity="0.45" strokeDasharray="4 6" />
        </g>
        {/* Ein Fluss: die eine geschwungene Linie, die das Bild „Karte“ macht. */}
        <path
          d="M-10 158 C 60 150, 78 120, 128 122 C 182 124, 196 92, 236 88 C 272 84, 288 62, 336 58"
          fill="none"
          stroke="var(--brand-light)"
          strokeWidth="7"
          strokeLinecap="round"
          opacity="0.5"
        />
        <path
          d="M-10 158 C 60 150, 78 120, 128 122 C 182 124, 196 92, 236 88 C 272 84, 288 62, 336 58"
          fill="none"
          stroke="var(--brand)"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.35"
        />

        {/* Die gesuchte Strecke: zeichnet sich selbst von Start nach Ziel. */}
        <path
          className="sketch-route"
          d="M40 168 C 92 160, 104 132, 150 126 C 196 120, 206 74, 250 66"
          fill="none"
          stroke="var(--brand)"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Haltestellen: pulsieren versetzt, wie Marker, die einfliegen. */}
        <g>
          {[
            [40, 168, 0],
            [96, 60, 0.25],
            [150, 126, 0.5],
            [210, 40, 0.15],
            [250, 66, 0.7],
            [292, 132, 0.35],
            [128, 178, 0.6],
          ].map(([cx, cy, delay], index) => (
            <circle
              key={index}
              className="sketch-stop"
              cx={cx}
              cy={cy}
              r="4"
              fill="var(--surface)"
              stroke="var(--brand)"
              strokeWidth="2"
              style={{ animationDelay: `${delay}s` }}
            />
          ))}
        </g>

        {/* Start und Ziel: markanter als die Zwischenpunkte. */}
        <circle cx="40" cy="168" r="6.5" fill="var(--brand)" />
        <circle cx="250" cy="66" r="4.5" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3" />
      </svg>

      {/* Wanderndes Licht über dem Ganzen: „es rechnet“. */}
      <div aria-hidden className="sketch-shimmer pointer-events-none absolute inset-0" />

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface)]/85 px-3 py-1.5 backdrop-blur-sm">
        <span className="inline-flex min-w-0 items-center gap-2 text-[12px] font-medium text-[var(--ink-muted)]">
          <span className="fp-now-dot size-1.5 shrink-0 rounded-full bg-[var(--brand)]" aria-hidden />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 text-[11px] font-semibold tabular text-[var(--brand)]">{seconds}s</span>
      </div>
    </div>
  );
}
