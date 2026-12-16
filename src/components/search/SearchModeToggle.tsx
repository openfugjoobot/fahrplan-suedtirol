"use client";

import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/cn";
import type { SearchMode } from "./searchMode";

/**
 * Schwebender Umschalter zwischen Suchmaske (Lupe) und Schnellwahl (Kreis).
 *
 * Sitzt als kleine „Floating"-Leiste ueber der Suchkarte (protruding), an
 * derselben Stelle in beiden Modi. Die aktive Seite ist markiert; ein Tipp
 * wechselt (Wunsch 16.12.).
 */
export function SearchModeToggle({
  mode,
  onMask,
  onRing,
}: {
  mode: SearchMode;
  onMask: () => void;
  onRing: () => void;
}) {
  const t = useT();
  const segment = (active: boolean) =>
    cn(
      "grid size-8 place-items-center rounded-full transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)]",
      active ? "bg-[var(--brand)] text-[var(--on-line)]" : "text-[var(--ink-muted)] hover:bg-[var(--canvas)]",
    );

  return (
    <div className="absolute -top-6 right-3 z-50 flex items-center gap-0.5 rounded-full border border-[var(--line)] bg-[var(--surface)] p-0.5 shadow-[var(--shadow-panel)]">
      <button
        type="button"
        onClick={onMask}
        aria-pressed={mode === "mask"}
        aria-label={t("ring.toMask")}
        title={t("ring.toMask")}
        className={segment(mode === "mask")}
      >
        <Icon name="search" size={16} />
      </button>
      <button
        type="button"
        onClick={onRing}
        aria-pressed={mode === "ring"}
        aria-label={t("ring.open")}
        title={t("ring.open")}
        className={segment(mode === "ring")}
      >
        <Icon name="circle-dot" size={16} />
      </button>
    </div>
  );
}
