"use client";

import { useT } from "@/i18n/provider";
import { cn } from "@/lib/cn";

/**
 * Dezenter Indikator im weissen Panel: zwei Punkte fuer die zwei Suchmasken.
 * Der aktive Punkt ist laenger und in der Markenfarbe; die Punkte sind
 * antippbar, um zwischen Suchmaske und Schnellwahl zu wechseln.
 */
export function SearchModeIndicator({
  mode,
  onSwitch,
}: {
  mode: "mask" | "ring";
  onSwitch?: () => void;
}) {
  const t = useT();
  return (
    <div
      data-testid="search-mode-indicator"
      className="mt-2 flex items-center justify-center gap-1"
    >
      {(["mask", "ring"] as const).map((target) => (
        <button
          key={target}
          type="button"
          onClick={() => {
            if (target !== mode) onSwitch?.();
          }}
          aria-label={t(target === "mask" ? "shell.searchMask" : "ring.title")}
          aria-pressed={mode === target}
          className="grid h-6 place-items-center px-1.5"
        >
          <span
            aria-hidden="true"
            className={cn(
              "block h-1.5 rounded-full transition-[width,background-color] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
              mode === target ? "w-4 bg-[var(--brand)]" : "w-1.5 bg-[var(--line)]",
            )}
          />
        </button>
      ))}
    </div>
  );
}
