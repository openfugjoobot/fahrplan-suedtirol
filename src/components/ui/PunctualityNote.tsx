"use client";

import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";

/** Was unter der Uhrzeit steht. */
export type PunctualitySub = "punctual" | "delay" | "planned" | "none";

/**
 * Abweichung als „+N"/„N" in der Verspätungsfarbe.
 * „pünktlich" erscheint nur bei echter Prognose (siehe `lib/timeLabel`).
 */
export function DeltaText({ minutes, muted = false }: { minutes: number; muted?: boolean }) {
  const t = useT();
  /*
    `muted` fuer VERGANGENE Halte: dort soll nichts mehr farbig leuchten —
    die Abweichung ist Geschichte, kein Signal. Ueberall sonst bleibt die
    Verspaetungsfarbe (Vorgabe: Rot nur fuer Kommendes/Aktuelles).
  */
  /*
    Sichtbar steht nur "+50"/"-3". Ohne Einheit liest ein Screenreader
    "plus fünfzig" — deshalb der ausgeschriebene Text daneben, `sr-only`.
  */
  const visible = minutes > 0 ? `+${minutes}` : minutes;
  const spoken =
    minutes === 0
      ? t("punctuality.punctual")
      : minutes > 0
        ? minutes === 1
          ? t("results.delayAriaOne")
          : t("results.delayAria", { min: minutes })
        : Math.abs(minutes) === 1
          ? t("punctuality.earlyAriaOne")
          : t("punctuality.earlyAria", { min: Math.abs(minutes) });
  const text = (
    <>
      <span aria-hidden="true">{visible}</span>
      <span className="sr-only">{spoken}</span>
    </>
  );
  if (muted) {
    return <span className="text-[var(--ink-muted)]">{text}</span>;
  }
  return (
    <span className="font-bold" style={{ color: "var(--delay)" }}>
      {text}
    </span>
  );
}

/**
 * Zweite Zeile unter einer Uhrzeit: „pünktlich", Planzeit + Abweichung oder
 * nur die Planzeit. Eine Stelle für Liste (`ConnectionRow`) und Detail
 * (`DetailRail`) — vorher stand dasselbe Markup doppelt.
 *
 * `alignEnd` ist die rechtsbündige Detail-Variante; Abstände bringt der
 * Aufrufer über `className` mit (Liste: `mt-1 leading-none`).
 */
export function PunctualityNote({
  sub,
  planned = null,
  delayMin = 0,
  alignEnd = false,
  cancelled = false,
  className,
}: {
  sub: PunctualitySub;
  planned?: string | null;
  delayMin?: number;
  alignEnd?: boolean;
  /** Fahrt faellt aus: „puenktlich“ waere ein Widerspruch. */
  cancelled?: boolean;
  className?: string;
}) {
  const t = useT();
  if (cancelled) return null;
  if (sub === "punctual") {
    return (
      <span className={cn("block text-xs font-semibold leading-none text-[var(--ok)]", className)}>
        {t("punctuality.punctual")}
      </span>
    );
  }
  if (sub === "delay") {
    return (
      <span
        data-planned
        className={cn(
          "flex items-baseline gap-1 text-xs leading-none text-[var(--ink-muted)] tabular",
          alignEnd && "justify-end",
          className,
        )}
      >
        {planned ?? ""}
        <DeltaText minutes={delayMin} />
      </span>
    );
  }
  if (sub === "planned") {
    return (
      <span className={cn("block text-xs leading-none text-[var(--ink-muted)] tabular", className)}>
        {planned}
      </span>
    );
  }
  return null;
}
