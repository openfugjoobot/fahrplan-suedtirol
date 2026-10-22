"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Statusspruch während einer Suche — wechselt im Sekundentakt.
 *
 * Kein Fortschrittsbalken, keine Prozentzahl (die gibt es hier nicht zu wissen),
 * sondern eine Abfolge ehrlicher Tätigkeiten: man sieht, dass die Abfrage
 * arbeitet, und woran sie gerade ist.
 */
const CONNECTION_STEPS = [
  "prüft Verbindung …",
  "sucht Anschlüsse …",
  "prüft Verspätungen …",
  "wägt Umstiege ab …",
  "liest die Meldungen …",
];

const DEPARTURE_STEPS = [
  "lädt Abfahrten …",
  "prüft Verspätungen …",
  "liest Steige …",
  "liest die Meldungen …",
];

const STEP_MS = 1400;

function useRotatingText(steps: string[]): string {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % steps.length), STEP_MS);
    return () => window.clearInterval(timer);
  }, [steps.length]);
  return steps[index % steps.length];
}

/** Ein grauer Balken; `--i` taktet das Atmen. */
function Bar({ className, index = 0 }: { className?: string; index?: number }) {
  return (
    <span
      aria-hidden
      className={cn("fp-bar block rounded-[4px] bg-[var(--line)]", className)}
      style={{ "--i": index } as React.CSSProperties}
    />
  );
}

/**
 * Ladezustand der Ergebnisliste.
 *
 * Füllt das Sheet mit Zeilen im Format der echten Verbindungen, nur ohne
 * Inhalt: Zeitblock, Linien-Badges, Zielzeile, Ankunftszeit. Darüber läuft
 * ein einzelnes Licht über die ganze Liste, darunter der wechselnde Status.
 * Beim Eintreffen der Ergebnisse springt nichts, weil Geometrie und Aufbau
 * identisch sind.
 */
export function ListLoading({
  label,
  rows = 5,
  variant = "connection",
}: {
  /** Klartext für Screenreader (die sichtbare Zeile wechselt). */
  label: string;
  rows?: number;
  /** Abfahrtszeilen haben ein anderes Format (Zeit links, Ziel rechts). */
  variant?: "connection" | "departure";
}) {
  const steps = variant === "departure" ? DEPARTURE_STEPS : CONNECTION_STEPS;
  const status = useRotatingText(steps);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div role="status" aria-live="polite" aria-label={label} className="min-h-0 flex-1 overflow-hidden px-1.5 py-1.5">
        {Array.from({ length: rows }).map((_, index) =>
          variant === "departure" ? (
            <div
              key={index}
              data-animate-row="departure"
              style={{ "--i": index } as React.CSSProperties}
              // Gleiche Spalten wie die echten Abfahrtszeilen, damit beim
              // Eintreffen der Daten nichts seitlich springt.
              className="grid grid-cols-[64px_68px_1fr_auto] items-center gap-x-3 px-4 py-2.5"
            >
              <div className="flex flex-col items-end gap-1.5">
                <Bar className="h-4 w-12" index={index} />
                <Bar className="h-2.5 w-8" index={index + 1} />
              </div>
              <div className="flex items-center">
                <Bar className="h-6 w-11 rounded-[var(--radius-badge)]" index={index} />
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Bar className="h-3.5 w-32" index={index + 1} />
                </div>
                <Bar className="h-2.5 w-16" index={index + 2} />
              </div>
            </div>
          ) : (
            <div
              key={index}
              data-animate-row=""
              style={{ "--i": index } as React.CSSProperties}
              className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 rounded-[var(--radius-field)] px-3 py-3"
            >
              {/* Startzeit: erwartete groß, geplante klein */}
              <div className="flex flex-col gap-1.5">
                <Bar className="h-5 w-14" index={index} />
                <Bar className="h-3 w-10" index={index + 1} />
              </div>
              {/* Etappen-Badges und Verbindungsdaten */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5">
                  <Bar className="h-6 w-12 rounded-[var(--radius-badge)]" index={index} />
                  <Bar className="h-6 w-10 rounded-[var(--radius-badge)]" index={index + 1} />
                </div>
                <Bar className="h-3 w-32" index={index + 2} />
              </div>
              {/* Ankunft */}
              <div className="flex flex-col items-end gap-1.5">
                <Bar className="h-5 w-14" index={index} />
                <Bar className="h-3 w-10" index={index + 1} />
              </div>
            </div>
          ),
        )}
      </div>

      {/* Ein Licht über der ganzen Liste — nicht pro Zeile. */}
      <div aria-hidden className="sketch-shimmer pointer-events-none absolute inset-0" />

      {/* Statuszeile im Fluss, nicht über den Zeilen: sie drückt nichts weg. */}
      <div className="mt-auto flex shrink-0 items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-2">
        <span className="inline-flex min-w-0 items-center gap-2 text-[12px] font-medium text-[var(--ink-muted)]">
          <span className="size-1.5 shrink-0 rounded-full bg-[var(--brand)] fp-bar" aria-hidden />
          <span key={status} className="truncate fp-status-swap">
            {status}
          </span>
        </span>
        <span className="shrink-0 text-[11px] font-semibold tabular text-[var(--brand)]">{seconds}s</span>
      </div>
    </div>
  );
}
