"use client";

import type { TransportMode } from "@/domain/transportModes";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/cn";

/*
  Beschriftung als Katalogschluessel, nicht als deutscher Text: Die Knoepfe
  tragen nur ein Symbol, ihr Name kommt aus `aria-label`/`title`. Fest
  „Zug"/„Seilbahn" hiess: Screenreader hoerten auf `/it/orari` Deutsch.
*/
const MODES = [
  { id: "bus", label: "search.modeBus", icon: "bus" },
  { id: "train", label: "search.modeTrain", icon: "train-front" },
  { id: "cable", label: "search.modeCable", icon: "cable-car" },
] as const;

/**
 * Verkehrsmittel umschalten. Mindestens eines bleibt an — sonst waere die
 * Suche ohne Verkehrsmittel leer. Dieselbe Regel fuer Maske und Schnellwahl.
 */
export function toggleTransportMode(
  current: TransportMode[],
  id: TransportMode,
): TransportMode[] {
  if (current.includes(id)) {
    return current.length > 1 ? current.filter((mode) => mode !== id) : current;
  }
  return [...current, id];
}

/**
 * Die drei Verkehrsmittel-Knoepfe — EINE Komponente fuer Suchmaske und
 * Schnellwahl, damit Groesse, Abstand, Druckrueckmeldung und Schaltregel
 * nicht auseinanderlaufen.
 */
export function ModeButtons({
  modes,
  onChange,
}: {
  modes: TransportMode[];
  onChange: (next: TransportMode[]) => void;
}) {
  const t = useT();

  return (
    <>
      {MODES.map((mode) => {
        const on = modes.includes(mode.id);
        return (
          <button
            key={mode.id}
            type="button"
            aria-pressed={on}
            onClick={() => {
              const next = toggleTransportMode(modes, mode.id);
              if (next !== modes) onChange(next);
            }}
            aria-label={t(mode.label)}
            title={t(mode.label)}
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-[var(--radius-pill)] border transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] active:scale-[0.96] md:size-9",
              on
                ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                : "border-[var(--line)] text-[var(--ink-muted)]",
            )}
          >
            <Icon name={mode.icon} size={17} />
          </button>
        );
      })}
    </>
  );
}
