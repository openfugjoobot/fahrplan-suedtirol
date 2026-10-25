import type { Punctuality } from "@/domain/punctuality";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";

/**
 * Colour reflects reality: green only for confirmed on-time, red for delays,
 * grey when no realtime data exists. The union prevents a false "on time".
 */
export function StatusDot({ punctuality }: { punctuality: Punctuality }) {
  const tone =
    punctuality.kind === "unknown"
      ? "bg-[var(--ink-muted)]"
      : punctuality.delayMin > 0
        ? "bg-[var(--cancel)]"
        : "bg-[var(--ok)]";
  /*
    `transition-colors`: der Punkt wechselt zwischen gruen/rot/grau, wenn eine
    neue Prognose kommt — vorher sprang die Farbe hart.
  */
  return <span aria-hidden className={cn("inline-block size-2 rounded-full align-middle transition-colors", tone)} />;
}

export function PunctualityLabel({
  punctuality,
  cancelled = false,
}: {
  punctuality: Punctuality;
  /** Fahrt faellt aus: „puenktlich“ oder „+N“ waeren ein Widerspruch. */
  cancelled?: boolean;
}) {
  const t = useT();
  if (cancelled) return null;
  if (punctuality.kind === "unknown") {
    return <span className="text-[var(--ink-muted)]">{t("punctuality.noRealtime")}</span>;
  }
  if (punctuality.delayMin > 0) {
    return <span className="font-semibold text-[var(--cancel)]">+{punctuality.delayMin} min</span>;
  }
  return <span className="font-semibold text-[var(--ok)]">{t("punctuality.punctual")}</span>;
}
