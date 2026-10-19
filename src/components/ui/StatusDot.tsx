import type { Punctuality } from "@/domain/punctuality";
import { cn } from "@/lib/cn";

/**
 * Colour reflects reality: green only for confirmed on-time, red for delays,
 * grey when no realtime data exists. The union prevents a false "on time".
 */
export function StatusDot({ punctuality }: { punctuality: Punctuality }) {
  const tone =
    punctuality.kind === "unknown"
      ? "bg-[var(--color-text-muted)]"
      : punctuality.delayMin > 0
        ? "bg-[var(--color-red)]"
        : "bg-[var(--color-green)]";
  return <span aria-hidden className={cn("inline-block size-2 rounded-full align-middle", tone)} />;
}

export function PunctualityLabel({ punctuality }: { punctuality: Punctuality }) {
  if (punctuality.kind === "unknown") {
    return <span className="text-[var(--color-text-muted)]">keine Echtzeit</span>;
  }
  if (punctuality.delayMin > 0) {
    return <span className="font-semibold text-[var(--color-red)]">+{punctuality.delayMin} min</span>;
  }
  return <span className="font-semibold text-[var(--color-green)]">pünktlich</span>;
}
