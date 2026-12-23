"use client";

import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

/**
 * Ein zuletzt gesuchter Weg als kompaktes Routen-Kaertchen: links die
 * Mini-Schiene (Start-Ring, gestrichelter Faden, Ziel-Punkt) wie in den
 * Suchfeldern, daneben Start und Ziel zweizeilig und gekuerzt, rechts die
 * eigene Tippflaeche zum Entfernen. Bleibt bei 44 px Hoehe, damit die Leiste
 * nicht hoeher wird als frueher die Pillen.
 *
 * Dieselbe Komponente traegt auch die letzte Fahrt im Fahrtenbuch. Dort gibt
 * es keine Suche zum Wiederholen (der Eintrag kennt nur Namen, keine
 * Haltestellen-IDs), deshalb ist `onPick` optional; `meta` haengt Datum und
 * Linien als dritte Zeile an.
 */
export function RouteChip({
  from,
  to,
  onPick,
  onRemove,
  removeLabel,
  meta,
  className,
}: {
  from: string;
  to: string;
  /** Fehlt der Handler, ist die Route reine Anzeige (Fahrtenbuch). */
  onPick?: () => void;
  onRemove: () => void;
  removeLabel: string;
  /** Kleine dritte Zeile: Datum und Linien. */
  meta?: string;
  className?: string;
}) {
  const caption = `${from} → ${to}`;
  // Der zugängliche Name muss den sichtbaren Text enthalten (WCAG 2.5.3),
  // sonst meldet axe `label-content-name-mismatch`.
  const zugänglich = meta ? `${caption}, ${meta}` : caption;

  const inhalt = (
    <>
      <span aria-hidden="true" className="flex shrink-0 flex-col items-center gap-0.5">
        <span className="size-2 rounded-full border-2 border-[var(--brand)] bg-[var(--surface)]" />
        <span
          className="h-2.5 w-0.5 rounded-full"
          style={{
            backgroundImage:
              "repeating-linear-gradient(to bottom, var(--line) 0 2px, transparent 2px 4px)",
          }}
        />
        <span className="size-2 rounded-full bg-[var(--brand)]" />
      </span>
      <span className="flex min-w-0 flex-col gap-px leading-tight">
        <span className="truncate text-[0.6875rem] leading-tight text-[var(--ink-muted)]">{from}</span>
        {/*
          Das Leerzeichen zwischen den beiden Zeilen ist bewusst: der
          zugängliche Name ist "von → nach", und WCAG 2.5.3 verlangt, dass der
          sichtbare Text darin vorkommt. Ohne das Leerzeichen liest die
          Prüfung die beiden Zeilen als ein Wort ("BozenMeran") und meldet
          `label-content-name-mismatch`. Im Flex-Container wird ein reiner
          Whitespace-Textknoten nicht gerendert (Flexbox-Spec), das Layout
          bleibt also unverändert.
        */}{" "}
        <span className="truncate text-xs font-semibold leading-tight text-[var(--ink)]">{to}</span>
        {meta ? (
          <span className="truncate text-[0.625rem] leading-tight text-[var(--ink-muted)]">
            {meta}
          </span>
        ) : null}
      </span>
    </>
  );

  return (
    <span
      className={cn(
        "inline-flex min-h-11 min-w-0 max-w-full items-stretch overflow-hidden rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--canvas)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:border-[var(--brand)]",
        className,
      )}
    >
      {onPick ? (
        <button
          type="button"
          onClick={onPick}
          title={caption}
          aria-label={zugänglich}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-l-[var(--radius-field)] py-1 pl-2.5 pr-2 text-left transition-[background-color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)] active:scale-[0.98]"
        >
          {inhalt}
        </button>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-2 py-1 pl-2.5 pr-2 text-left">
          {inhalt}
        </span>
      )}
      <span aria-hidden="true" className="my-1 w-px shrink-0 bg-[var(--line)]" />
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="grid w-8 shrink-0 place-items-center rounded-r-[var(--radius-field)] text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)] hover:text-[var(--ink)]"
      >
        <Icon name="x" size={13} />
      </button>
    </span>
  );
}
