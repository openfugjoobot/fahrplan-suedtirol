"use client";

import type { Punctuality } from "@/domain/punctuality";
import { motOf, LineBadge } from "@/components/ui/LineBadge";

/** Abweichung ab zwei Minuten, sonst nichts. Ohne Echtzeit: „Planzeit". */
export function DelayBadge({ punctuality }: { punctuality: Punctuality }) {
  if (punctuality.kind === "unknown") {
    return <span className="text-[12px] text-[var(--ink-muted)]">Planzeit</span>;
  }
  if (punctuality.delayMin < 2) return null;
  return (
    <span
      className="rounded-[var(--radius-badge)] px-1.5 py-0.5 text-[12px] font-bold tabular"
      style={{ color: "var(--delay)", background: "var(--delay-soft)" }}
    >
      +{punctuality.delayMin}
    </span>
  );
}

export { LineBadge, motOf };
