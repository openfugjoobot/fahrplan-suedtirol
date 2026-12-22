"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";

/**
 * Statusspruch während einer Suche — wechselt im Sekundentakt.
 *
 * Kein Fortschrittsbalken, keine Prozentzahl (die gibt es hier nicht zu wissen),
 * sondern eine Abfolge ehrlicher Tätigkeiten: man sieht, dass die Abfrage
 * arbeitet, und woran sie gerade ist.
 */
const CONNECTION_STEP_KEYS = [
  "results.step1",
  "results.step2",
  "results.step3",
  "results.step4",
  "results.step5",
] as const;

const DEPARTURE_STEP_KEYS = [
  "results.stepDep1",
  "results.stepDep2",
  "results.stepDep3",
  "results.stepDep4",
] as const;

const STEP_MS = 1400;

function useRotatingText(steps: string[]): string {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % steps.length), STEP_MS);
    return () => window.clearInterval(timer);
  }, [steps.length]);
  return steps[index % steps.length] ?? "";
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
 * Inhalt: Zeitblock, Linien-Badges, Zielzeile, Ankunftszeit. Darüber steht der
 * wechselnde Status (Text + Sekunden), über der ganzen Liste läuft ein
 * einzelnes Licht. Beim Eintreffen der Ergebnisse springt nichts, weil
 * Geometrie und Aufbau identisch sind.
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
  const t = useT();
  const stepKeys = variant === "departure" ? DEPARTURE_STEP_KEYS : CONNECTION_STEP_KEYS;
  const steps = stepKeys.map((key) => t(key));
  const status = useRotatingText(steps);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, []);

  return (
    /*
      `min-h-full`: die Skelettflaeche ist mindestens so hoch wie der
      Scrollbereich des Blatts, damit das Blatt im Ladezustand nicht
      zusammenschrumpft. Kein `h-full`: auf dem Desktop ist die Blatthoehe
      inhaltsabhaengig, eine Prozent-Hoehe kollabierte dort. Die Zeilen
      werden im Zeilen-Container beschnitten (`overflow-hidden`).
    */
    <div className="relative flex min-h-full flex-1 flex-col">
      {/*
        Statuszeile oben, ueber den Zeilen (Wunsch 22.12.). Fruehere Fassung:
        sticky am unteren Blattrand — dort war sie in einem kurzen Blatt nur
        noch Beiwerk zur Zeile darunter.

        Die Zeile ist die der Abfahrts-Anzeige „vor X s aktualisiert"
        (`Freshness` in `NearbyDepartures`): gleiches `px-4 py-1.5`, gleiche
        Schriftgroesse, Punkt davor. Innerhalb der Zeile steht der Text links,
        der Sekundenzaehler rechts (Wunsch 22.12.) — die Zeile selbst bleibt
        aber oben. Bei den Verbindungen gibt es diesen Zaehler nach dem Laden
        nicht; die Zeile steht trotzdem an derselben Stelle, damit beide
        Ansichten gleich aussehen.

        Kein `sticky`/`bg` mehr: sie ueberlappt keine Zeilen.
      */}
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-1.5 text-xs text-[var(--ink-muted)]">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
          <span className="size-1.5 shrink-0 rounded-full bg-[var(--brand)] fp-bar" aria-hidden />
          <span key={status} className="truncate fp-status-swap">
            {status}
          </span>
        </span>
        <span className="shrink-0 font-semibold tabular text-[var(--brand)]">{seconds}s</span>
      </div>

      {/*
        Kein eigenes `px`/`py` mehr: das kam zusätzlich zum Innenabstand des
        Ergebnisfeldes und rückte die Skeleton-Zeilen 6 px weiter nach innen
        als die echten Zeilen — beim Eintreffen der Ergebnisse sprang die
        Liste seitlich. Die Zeilen bringen ihren eigenen `px-3`/`px-4` mit.
      */}
      <div role="status" aria-live="polite" aria-label={label} className="min-h-0 flex-1 overflow-hidden">
        {Array.from({ length: rows }).map((_, index) =>
          variant === "departure" ? (
            <div
              key={index}
              data-animate-row="departure"
              style={{ "--i": index } as React.CSSProperties}
              // Gleiche Spalten und Abstände wie die echten Abfahrtszeilen
              // (Zeit | Linie+Ziel | Steig), damit beim Eintreffen der Daten
              // nichts seitlich springt.
              className="grid grid-cols-[64px_1fr_auto] items-center gap-x-3 px-4 py-2"
            >
              <div className="flex flex-col items-end gap-1.5">
                <Bar className="h-4 w-12" index={index} />
                <Bar className="h-2.5 w-8" index={index + 1} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <Bar className="h-6 w-11 shrink-0 rounded-[var(--radius-badge)]" index={index} />
                <Bar className="h-3.5 w-32" index={index + 1} />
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
    </div>
  );
}
